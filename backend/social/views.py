import re
from collections import defaultdict

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from notes.models import Note
from users.models import AppUser

from .models import Comment, Vote

MENTION_RE = re.compile(r"(?<!\w)@([A-Za-z0-9_]+)")
VALID_SORTS = {"top", "new", "oldest"}


def _serialize_mention_user(user):
    return {
        "id": user.id,
        "display_name": user.display_name,
        "handle": user.mention_handle,
    }


def _extract_mentioned_users(content):
    handles = {handle.lower() for handle in MENTION_RE.findall(content or "")}
    if not handles:
        return []

    users = [user for user in AppUser.objects.all() if user.mention_handle.lower() in handles]
    users.sort(key=lambda user: user.display_name.lower())
    return [_serialize_mention_user(user) for user in users]


def _build_comment_tree(comments, request_user, sort):
    comments_by_id = {comment.id: comment for comment in comments}
    children_map = defaultdict(list)
    root_comments = []

    for comment in comments:
        if comment.parent_id and comment.parent_id in comments_by_id:
            children_map[comment.parent_id].append(comment)
        else:
            root_comments.append(comment)

    descendant_cache = {}
    latest_activity_cache = {}
    mention_lookup = {user.mention_handle.lower(): user for user in AppUser.objects.all()}

    def descendant_count(comment_id):
        if comment_id in descendant_cache:
            return descendant_cache[comment_id]

        total = 0
        for child in children_map.get(comment_id, []):
            total += 1 + descendant_count(child.id)
        descendant_cache[comment_id] = total
        return total

    def latest_activity(comment_id):
        if comment_id in latest_activity_cache:
            return latest_activity_cache[comment_id]

        comment = comments_by_id[comment_id]
        latest = comment.edited_at or comment.created_at
        for child in children_map.get(comment_id, []):
            child_latest = latest_activity(child.id)
            if child_latest > latest:
                latest = child_latest
        latest_activity_cache[comment_id] = latest
        return latest

    def sort_comments(items):
        if sort == "new":
            return sorted(items, key=lambda item: item.created_at, reverse=True)
        if sort == "oldest":
            return sorted(items, key=lambda item: item.created_at)
        return sorted(
            items,
            key=lambda item: (
                descendant_count(item.id),
                latest_activity(item.id),
                item.created_at,
            ),
            reverse=True,
        )

    def serialize(comment, depth=0):
        replies = [serialize(child, depth + 1) for child in sort_comments(children_map.get(comment.id, []))]
        mentioned_users = []
        for handle in {match.lower() for match in MENTION_RE.findall(comment.content or "")}:
            user = mention_lookup.get(handle)
            if user:
                mentioned_users.append(_serialize_mention_user(user))
        mentioned_users.sort(key=lambda user: user["display_name"].lower())
        return {
            "id": comment.id,
            "author": comment.user.display_name,
            "author_handle": comment.user.mention_handle,
            "author_id": comment.user_id,
            "content": comment.content,
            "created_at": comment.created_at,
            "edited_at": comment.edited_at,
            "is_edited": bool(comment.edited_at),
            "parent_id": comment.parent_id,
            "depth": depth,
            "reply_count": len(children_map.get(comment.id, [])),
            "descendant_count": descendant_count(comment.id),
            "mentioned_users": mentioned_users,
            "can_edit": bool(request_user and request_user.id == comment.user_id),
            "can_delete": bool(request_user and request_user.id == comment.user_id),
            "replies": replies,
        }

    return [serialize(comment) for comment in sort_comments(root_comments)]


class CommentWriteSerializer(serializers.Serializer):
    content = serializers.CharField(max_length=4000, trim_whitespace=True)
    parent_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        note = self.context["note"]
        parent_id = attrs.get("parent_id")
        if parent_id is None:
            return attrs

        try:
            parent = Comment.objects.get(id=parent_id, note=note)
        except Comment.DoesNotExist as exc:
            raise serializers.ValidationError({"parent_id": "Parent comment was not found."}) from exc

        attrs["parent"] = parent
        return attrs


class VoteView(APIView):
    def post(self, request, pk):
        try:
            note = Note.objects.get(pk=pk)
        except Note.DoesNotExist:
            return Response(status=404)

        value = request.data.get("value")
        if value not in (1, -1):
            return Response({"error": "value must be 1 or -1"}, status=400)

        with transaction.atomic():
            existing = Vote.objects.filter(user=request.user, note=note).first()
            if existing:
                if existing.value == value:
                    if value == 1:
                        note.like_count = max(0, note.like_count - 1)
                    else:
                        note.dislike_count = max(0, note.dislike_count - 1)
                    existing.delete()
                    note.save(update_fields=["like_count", "dislike_count"])
                    action = "removed"
                else:
                    old = existing.value
                    existing.value = value
                    existing.save(update_fields=["value"])
                    if old == 1:
                        note.like_count = max(0, note.like_count - 1)
                        note.dislike_count += 1
                    else:
                        note.dislike_count = max(0, note.dislike_count - 1)
                        note.like_count += 1
                    note.save(update_fields=["like_count", "dislike_count"])
                    action = "switched"
            else:
                Vote.objects.create(user=request.user, note=note, value=value)
                if value == 1:
                    note.like_count += 1
                else:
                    note.dislike_count += 1
                note.save(update_fields=["like_count", "dislike_count"])
                action = "added"

        note.refresh_from_db()
        return Response(
            {
                "action": action,
                "like_count": note.like_count,
                "dislike_count": note.dislike_count,
            }
        )


class CommentListCreateView(APIView):
    def _create_comment(self, request, note, payload):
        serializer = CommentWriteSerializer(data=payload, context={"note": note})
        serializer.is_valid(raise_exception=True)
        comment = Comment.objects.create(
            user=request.user,
            note=note,
            parent=serializer.validated_data.get("parent"),
            content=serializer.validated_data["content"].strip(),
        )
        comment = Comment.objects.select_related("user", "parent").get(id=comment.id)
        return Response(
            _build_comment_tree([comment], request.user, "oldest")[0],
            status=status.HTTP_201_CREATED,
        )

    def get(self, request, pk):
        sort = request.query_params.get("sort", "top")
        if sort not in VALID_SORTS:
            sort = "top"

        if not Note.objects.filter(id=pk).exists():
            return Response(status=404)

        comments = list(
            Comment.objects.filter(note_id=pk)
            .select_related("user", "parent")
            .order_by("created_at", "id")
        )
        return Response(_build_comment_tree(comments, request.user, sort))

    def post(self, request, pk):
        try:
            note = Note.objects.get(pk=pk)
        except Note.DoesNotExist:
            return Response(status=404)

        return self._create_comment(request, note, request.data)


class ReplyCreateView(APIView):
    def post(self, request, note_pk, comment_pk):
        try:
            note = Note.objects.get(pk=note_pk)
        except Note.DoesNotExist:
            return Response(status=404)

        payload = dict(request.data)
        payload["parent_id"] = comment_pk
        return CommentListCreateView()._create_comment(request, note, payload)


class CommentDetailView(APIView):
    def patch(self, request, comment_id):
        try:
            comment = Comment.objects.select_related("user", "parent").get(id=comment_id)
        except Comment.DoesNotExist:
            return Response(status=404)

        if comment.user_id != request.user.id:
            return Response({"error": "You can only edit your own comments."}, status=403)

        serializer = CommentWriteSerializer(
            data={"content": request.data.get("content", ""), "parent_id": comment.parent_id},
            context={"note": comment.note},
        )
        serializer.is_valid(raise_exception=True)

        comment.content = serializer.validated_data["content"].strip()
        comment.edited_at = timezone.now()
        comment.save(update_fields=["content", "edited_at"])

        comment = Comment.objects.select_related("user", "parent").get(id=comment.id)
        return Response(_build_comment_tree([comment], request.user, "oldest")[0])

    def delete(self, request, comment_id):
        try:
            comment = Comment.objects.get(id=comment_id)
        except Comment.DoesNotExist:
            return Response(status=404)

        if comment.user_id != request.user.id:
            return Response({"error": "You can only delete your own comments."}, status=403)

        deleted_id = comment.id
        comment.delete()
        return Response({"status": "deleted", "id": deleted_id})
