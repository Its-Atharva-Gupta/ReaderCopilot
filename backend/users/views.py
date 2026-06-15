import os
import re
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from django.db.models import Q, Sum
from rest_framework import serializers
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from analytics.models import CopilotQuery, NoteView
from notes.models import Note
from notes.serializers import NoteSerializer
from social.models import Comment
from .firebase import verify_firebase_token
from .models import AppUser, InviteCode

USERNAME_RE = re.compile(r"[^a-z0-9_]+")


def build_username_candidate(raw_value: str) -> str:
    normalized = USERNAME_RE.sub("_", (raw_value or "").strip().lower()).strip("_")
    return normalized[:32] or "student"


def generate_unique_username(raw_value: str, exclude_user_id: int | None = None) -> str:
    base = build_username_candidate(raw_value)
    candidate = base
    suffix = 2

    while True:
        queryset = AppUser.objects.filter(username=candidate)
        if exclude_user_id is not None:
            queryset = queryset.exclude(id=exclude_user_id)
        if not queryset.exists():
            return candidate

        suffix_str = str(suffix)
        truncated_base = base[: max(1, 32 - len(suffix_str) - 1)]
        candidate = f"{truncated_base}_{suffix_str}"
        suffix += 1


class ProfileUpdateSerializer(serializers.Serializer):
    display_name = serializers.CharField(max_length=100, required=False, trim_whitespace=True)
    username = serializers.CharField(max_length=32, required=False, trim_whitespace=True)
    profile_picture_url = serializers.URLField(required=False, allow_blank=True)

    def validate_username(self, value):
        if not value.strip():
            raise serializers.ValidationError("Username cannot be empty.")

        normalized = build_username_candidate(value)
        if len(normalized) < 3:
            raise serializers.ValidationError(
                "Username must contain at least 3 letters, numbers, or underscores."
            )

        user = self.context["request"].user
        if AppUser.objects.filter(username=normalized).exclude(id=user.id).exists():
            raise serializers.ValidationError("That username is already taken.")

        return normalized


def serialize_user_profile(user: AppUser) -> dict:
    return {
        "display_name": user.display_name,
        "username": user.username or generate_unique_username(user.display_name or user.email, user.id),
        "email": user.email,
        "is_staff_member": user.is_staff_member,
        "mention_handle": user.mention_handle,
        "profile_picture_url": user.profile_picture_url,
        "created_at": user.created_at,
    }


def serialize_profile_stats(user: AppUser) -> dict:
    notes = user.notes.all()
    total_likes = notes.aggregate(total=Sum("like_count"))["total"] or 0
    total_dislikes = notes.aggregate(total=Sum("dislike_count"))["total"] or 0
    recent_copilot_queries = CopilotQuery.objects.filter(user=user).order_by("-queried_at")[:5]
    note_ids = list(notes.values_list("id", flat=True))

    most_liked_note = (
        notes.order_by("-like_count", "-created_at")
        .values("id", "title", "like_count", "dislike_count")
        .first()
    )

    return {
        "notes_uploaded": notes.count(),
        "teacher_verified_notes": notes.filter(is_teacher_verified=True).count(),
        "likes_received": total_likes,
        "dislikes_received": total_dislikes,
        "net_score": total_likes - total_dislikes,
        "comments_received": Comment.objects.filter(note_id__in=note_ids).count(),
        "comments_written": user.comment_set.count(),
        "note_views": NoteView.objects.filter(note_id__in=note_ids).count(),
        "unique_viewers": NoteView.objects.filter(note_id__in=note_ids)
        .values("user_id")
        .distinct()
        .count(),
        "copilot_queries": user.copilot_queries.count(),
        "note_views_logged": user.note_views.count(),
        "most_liked_note": most_liked_note,
        "recent_copilot_activity": [
            {
                "subject_name": query.subject.name if query.subject else "",
                "chapter_title": query.chapter.title if query.chapter else "",
                "queried_at": query.queried_at,
            }
            for query in recent_copilot_queries
        ],
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            id_token = request.data.get("id_token")
            invite_code = request.data.get("invite_code", "").strip().upper()

            if not id_token:
                return Response({"error": "id_token required"}, status=400)

            try:
                decoded = verify_firebase_token(id_token)
            except Exception as exc:
                if settings.DEBUG:
                    return Response({"error": f"Invalid Firebase token: {exc}"}, status=401)
                return Response({"error": "Invalid Firebase token"}, status=401)

            uid = decoded["uid"]
            email = decoded.get("email", "")
            display_name = decoded.get("name") or email.split("@")[0] or "Student"

            if AppUser.objects.filter(firebase_uid=uid).exists():
                return Response({"status": "already_registered"})

            try:
                code_obj = InviteCode.objects.get(code=invite_code, used_by__isnull=True)
            except InviteCode.DoesNotExist:
                return Response({"error": "Invalid or already-used invite code"}, status=400)

            user = AppUser.objects.create(
                firebase_uid=uid,
                email=email,
                display_name=display_name,
                username=generate_unique_username(display_name or email),
                invite_code_used=invite_code,
            )
            code_obj.used_by = user
            code_obj.save(update_fields=["used_by"])

            return Response({"status": "registered", "display_name": user.display_name})
        except Exception as exc:
            if settings.DEBUG:
                return Response({"error": f"Register failed: {type(exc).__name__}: {exc}"}, status=500)
            raise


class MeView(APIView):
    def get(self, request):
        return Response(serialize_user_profile(request.user))


class ProfileView(APIView):
    def get(self, request):
        user = request.user
        notes = Note.objects.filter(uploader=user).select_related("chapter__subject", "uploader")
        return Response(
            {
                "profile": serialize_user_profile(user),
                "stats": serialize_profile_stats(user),
                "notes": NoteSerializer(notes, many=True).data,
            }
        )

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        user = request.user
        changed_fields = []

        if "display_name" in serializer.validated_data:
            user.display_name = serializer.validated_data["display_name"].strip() or user.display_name
            changed_fields.append("display_name")
        if "username" in serializer.validated_data:
            user.username = serializer.validated_data["username"]
            changed_fields.append("username")
        if "profile_picture_url" in serializer.validated_data:
            user.profile_picture_url = serializer.validated_data["profile_picture_url"]
            changed_fields.append("profile_picture_url")

        if changed_fields:
            user.save(update_fields=changed_fields)

        return Response({"profile": serialize_user_profile(user)})


class ProfilePictureUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response({"error": "file required"}, status=400)

        ext = os.path.splitext(upload.name)[1].lower() or ".bin"
        file_name = f"profiles/{request.user.firebase_uid}/{uuid.uuid4().hex}{ext}"
        saved_path = default_storage.save(file_name, upload)
        file_url = request.build_absolute_uri(settings.MEDIA_URL + saved_path)
        request.user.profile_picture_url = file_url
        request.user.save(update_fields=["profile_picture_url"])
        return Response({"url": file_url}, status=201)


class MentionableUsersView(APIView):
    def get(self, request):
        query = request.query_params.get("q", "").strip()
        users = AppUser.objects.all()

        if query:
            users = users.filter(
                Q(display_name__icontains=query)
                | Q(email__icontains=query)
            )

        results = [
            {
                "id": user.id,
                "display_name": user.display_name,
                "email": user.email,
                "handle": user.mention_handle,
            }
            for user in users.order_by("display_name")[:8]
        ]
        return Response(results)

# Create your views here.
