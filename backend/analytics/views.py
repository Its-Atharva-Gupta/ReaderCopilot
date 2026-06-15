from datetime import timedelta

from django.db.models import Avg, Count, F, FloatField, Q, Sum
from django.db.models.expressions import ExpressionWrapper
from django.db.models.functions import Length, TruncMonth, TruncWeek
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from notes.models import Chapter, Note
from social.models import Comment, Vote
from users.models import AppUser, InviteCode

from .models import CopilotQuery, NoteView


class DashboardStatsView(APIView):
    def get(self, request):
        months = self._parse_months(request.query_params.get("months", 6))
        since = timezone.now() - timedelta(days=30 * months)

        return Response(
            {
                "overview": self._overview(since),
                "monthly_growth": self._monthly_growth(since),
                "weekly_activity": self._weekly_activity(since),
                "content": self._content_breakdown(),
                "engagement": self._engagement(since),
                "community": self._community(since),
                "copilot": self._copilot(since),
                "retention": self._retention(since),
                "leaderboard": self._leaderboard(),
            }
        )

    def _parse_months(self, raw_months):
        try:
            return min(max(int(raw_months), 1), 24)
        except (TypeError, ValueError):
            return 6

    def _overview(self, since):
        total_notes = Note.objects.count()
        verified_notes = Note.objects.filter(is_teacher_verified=True).count()
        total_users = AppUser.objects.count()
        total_likes = Vote.objects.filter(value=1).count()
        total_dislikes = Vote.objects.filter(value=-1).count()
        total_comments = Comment.objects.count()
        total_views = NoteView.objects.count()
        total_copilot = CopilotQuery.objects.count()
        new_notes_period = Note.objects.filter(created_at__gte=since).count()
        new_users_period = AppUser.objects.filter(created_at__gte=since).count()

        verified_pct = round(verified_notes / total_notes * 100, 1) if total_notes else 0
        like_ratio = (
            round(total_likes / (total_likes + total_dislikes) * 100, 1)
            if (total_likes + total_dislikes)
            else 0
        )

        return {
            "total_notes": total_notes,
            "total_users": total_users,
            "total_likes": total_likes,
            "total_dislikes": total_dislikes,
            "total_comments": total_comments,
            "total_views": total_views,
            "total_copilot_queries": total_copilot,
            "teacher_verified_pct": verified_pct,
            "like_ratio_pct": like_ratio,
            "new_notes_this_period": new_notes_period,
            "new_users_this_period": new_users_period,
        }

    def _monthly_growth(self, since):
        return {
            "notes": _serialize_monthly(self._monthly_counts(Note.objects, "created_at", since)),
            "users": _serialize_monthly(self._monthly_counts(AppUser.objects, "created_at", since)),
            "likes": _serialize_monthly(
                self._monthly_counts(Vote.objects.filter(value=1), "created_at", since)
            ),
            "comments": _serialize_monthly(
                self._monthly_counts(Comment.objects, "created_at", since)
            ),
            "views": _serialize_monthly(
                self._monthly_counts(NoteView.objects, "viewed_at", since)
            ),
            "copilot": _serialize_monthly(
                self._monthly_counts(CopilotQuery.objects, "queried_at", since)
            ),
            "verified": _serialize_monthly(
                self._monthly_counts(
                    Note.objects.filter(is_teacher_verified=True), "created_at", since
                )
            ),
        }

    def _weekly_activity(self, since):
        return {
            "notes": _serialize_weekly(self._weekly_counts(Note.objects, "created_at", since)),
            "views": _serialize_weekly(self._weekly_counts(NoteView.objects, "viewed_at", since)),
            "copilot": _serialize_weekly(
                self._weekly_counts(CopilotQuery.objects, "queried_at", since)
            ),
            "comments": _serialize_weekly(
                self._weekly_counts(Comment.objects, "created_at", since)
            ),
        }

    def _content_breakdown(self):
        by_class = list(
            Note.objects.values(class_level=F("chapter__subject__class_level"))
            .annotate(count=Count("id"))
            .order_by("class_level")
        )

        by_subject = list(
            Chapter.objects.values(
                "subject_id",
                "subject__name",
                "subject__class_level",
            )
            .annotate(
                total_chapters=Count("id", distinct=True),
                verified_chapters=Count(
                    "id",
                    filter=Q(notes__is_teacher_verified=True),
                    distinct=True,
                ),
            )
            .order_by("-verified_chapters", "-total_chapters", "subject")[:15]
        )

        chapter_coverage = list(
            Chapter.objects.annotate(
                note_count=Count("notes"),
                verified_note_count=Count("notes", filter=Q(notes__is_teacher_verified=True)),
                has_verified_note=Count("notes", filter=Q(notes__is_teacher_verified=True)),
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
            .values(
                "title",
                "number",
                "subject_name",
                "class_level",
                "note_count",
                "verified_note_count",
                "has_verified_note",
            )
            .order_by("class_level", "subject_name", "number")
        )

        uncovered_chapters = list(
            Chapter.objects.annotate(note_count=Count("notes"))
            .filter(note_count=0)
            .values(
                "title",
                "number",
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
            .order_by("class_level", "subject_name", "number")
        )

        verified_by_subject = list(
            Note.objects.filter(is_teacher_verified=True)
            .values(subject=F("chapter__subject__name"))
            .annotate(verified_count=Count("id"))
            .order_by("-verified_count", "subject")[:10]
        )

        return {
            "by_class": by_class,
            "by_subject": [
                {
                    "subject_id": row["subject_id"],
                    "subject": row["subject__name"],
                    "class_level": row["subject__class_level"],
                    "total_chapters": row["total_chapters"],
                    "verified_chapters": row["verified_chapters"],
                    "verified_chapter_completion_pct": round(
                        row["verified_chapters"] / row["total_chapters"] * 100, 1
                    )
                    if row["total_chapters"]
                    else 0,
                }
                for row in by_subject
            ],
            "chapter_coverage": chapter_coverage,
            "uncovered_chapters": uncovered_chapters,
            "verified_by_subject": verified_by_subject,
        }

    def _engagement(self, since):
        mau_per_month = list(
            NoteView.objects.filter(viewed_at__gte=since)
            .annotate(month=TruncMonth("viewed_at"))
            .values("month")
            .annotate(active_users=Count("user", distinct=True))
            .order_by("month")
            .values("month", "active_users")
        )

        avg_likes = Note.objects.aggregate(avg=Avg("like_count"))["avg"] or 0
        avg_views = (
            Note.objects.annotate(view_count=Count("views")).aggregate(avg=Avg("view_count"))["avg"] or 0
        )

        notes_with_views = Note.objects.annotate(view_count=Count("views")).filter(view_count__gt=0)
        conversion_rate = round(
            notes_with_views.aggregate(
                avg_conversion=Avg(
                    ExpressionWrapper(
                        F("like_count") * 100.0 / F("view_count"),
                        output_field=FloatField(),
                    )
                )
            )["avg_conversion"]
            or 0,
            1,
        )

        most_viewed = list(
            Note.objects.annotate(view_count=Count("views"))
            .order_by("-view_count", "-like_count", "title")[:10]
            .values("id", "title", "view_count", "like_count", subject=F("chapter__subject__name"))
        )

        most_liked = list(
            Note.objects.annotate(
                uploader_name=F("uploader__display_name"),
                subject_name=F("chapter__subject__name"),
            )
            .order_by("-like_count", "title")[:10]
            .values(
                "id",
                "title",
                "like_count",
                "dislike_count",
                "is_teacher_verified",
                "uploader_name",
                "subject_name",
            )
        )

        most_commented = list(
            Note.objects.annotate(comment_count=Count("comments"))
            .order_by("-comment_count", "title")[:10]
            .values("id", "title", "comment_count", subject=F("chapter__subject__name"))
        )

        most_commented_chapters = list(
            Chapter.objects.annotate(comment_count=Count("notes__comments"))
            .order_by("-comment_count", "subject__name", "number")[:10]
            .values(
                "title",
                "number",
                "comment_count",
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
        )

        total_top_level = Comment.objects.filter(parent__isnull=True).count()
        with_replies = (
            Comment.objects.filter(parent__isnull=True, replies__isnull=False).distinct().count()
        )
        reply_rate = round(with_replies / total_top_level * 100, 1) if total_top_level else 0
        avg_comment_length = (
            Comment.objects.aggregate(avg=Avg(Length("content")))["avg"] or 0
        )

        return {
            "mau_per_month": _serialize_monthly(mau_per_month, value_key="active_users"),
            "avg_likes_per_note": round(avg_likes, 2),
            "avg_views_per_note": round(avg_views, 2),
            "view_to_like_conversion": conversion_rate,
            "most_viewed_notes": most_viewed,
            "most_liked_notes": most_liked,
            "most_commented_notes": most_commented,
            "most_commented_chapters": most_commented_chapters,
            "comment_reply_rate_pct": reply_rate,
            "avg_comment_length": round(avg_comment_length, 2),
        }

    def _community(self, since):
        signups_per_month = list(
            AppUser.objects.filter(created_at__gte=since)
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

        total_codes = InviteCode.objects.count()
        used_codes = InviteCode.objects.filter(used_by__isnull=False).count()
        invite_usage_pct = round(used_codes / total_codes * 100, 1) if total_codes else 0

        lurker_count = AppUser.objects.annotate(note_count=Count("notes")).filter(note_count=0).count()
        total_users = AppUser.objects.count()
        lurker_pct = round(lurker_count / total_users * 100, 1) if total_users else 0

        half = since + (timezone.now() - since) / 2
        uploaders_first_half = set(
            Note.objects.filter(created_at__gte=since, created_at__lt=half)
            .values_list("uploader_id", flat=True)
            .distinct()
        )
        uploaders_second_half = set(
            Note.objects.filter(created_at__gte=half)
            .values_list("uploader_id", flat=True)
            .distinct()
        )
        retained = len(uploaders_first_half & uploaders_second_half)
        uploader_retention_pct = (
            round(retained / len(uploaders_first_half) * 100, 1) if uploaders_first_half else 0
        )

        return {
            "signups_per_month": _serialize_monthly(signups_per_month),
            "invite_usage_pct": invite_usage_pct,
            "total_invites": total_codes,
            "used_invites": used_codes,
            "lurker_pct": lurker_pct,
            "lurker_count": lurker_count,
            "uploader_retention_pct": uploader_retention_pct,
        }

    def _copilot(self, since):
        total_queries = CopilotQuery.objects.count()
        total_users = AppUser.objects.count()
        avg_queries_per_user = round(total_queries / total_users, 2) if total_users else 0

        most_queried_subjects = list(
            CopilotQuery.objects.filter(subject__isnull=False)
            .values(subject_name=F("subject__name"))
            .annotate(query_count=Count("id"))
            .order_by("-query_count", "subject_name")[:10]
        )

        most_queried_chapters = list(
            CopilotQuery.objects.filter(chapter__isnull=False)
            .values(
                chapter_title=F("chapter__title"),
                chapter_number=F("chapter__number"),
                subject_name=F("chapter__subject__name"),
                class_level=F("chapter__subject__class_level"),
            )
            .annotate(query_count=Count("id"))
            .order_by("-query_count", "chapter_title")[:10]
        )

        queries_per_month = list(
            CopilotQuery.objects.filter(queried_at__gte=since)
            .annotate(month=TruncMonth("queried_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

        copilot_adoption = CopilotQuery.objects.values("user").distinct().count()
        copilot_adoption_pct = round(copilot_adoption / total_users * 100, 1) if total_users else 0

        return {
            "total_queries": total_queries,
            "avg_queries_per_user": avg_queries_per_user,
            "copilot_adoption_pct": copilot_adoption_pct,
            "most_queried_subjects": most_queried_subjects,
            "most_queried_chapters": most_queried_chapters,
            "queries_per_month": _serialize_monthly(queries_per_month),
        }

    def _retention(self, since):
        cohorts = list(
            AppUser.objects.filter(created_at__gte=since)
            .annotate(cohort_month=TruncMonth("created_at"))
            .values("cohort_month")
            .annotate(cohort_size=Count("id"))
            .order_by("cohort_month")
        )

        result = []
        for cohort in cohorts:
            month = cohort["cohort_month"]
            next_month_start = (month.replace(day=1) + timedelta(days=32)).replace(day=1)
            next_month_end = (next_month_start + timedelta(days=32)).replace(day=1)

            retained = (
                NoteView.objects.filter(
                    viewed_at__gte=next_month_start,
                    viewed_at__lt=next_month_end,
                    user__created_at__gte=month,
                    user__created_at__lt=next_month_start,
                )
                .values("user")
                .distinct()
                .count()
            )

            size = cohort["cohort_size"]
            result.append(
                {
                    "month": month.strftime("%b %Y"),
                    "cohort_size": size,
                    "retained": retained,
                    "retention_pct": round(retained / size * 100, 1) if size else 0,
                }
            )

        return result

    def _leaderboard(self):
        top_uploaders = list(
            AppUser.objects.annotate(
                note_count=Count("notes"),
                total_likes=Sum("notes__like_count"),
                verified_count=Count("notes", filter=Q(notes__is_teacher_verified=True)),
            )
            .order_by("-verified_count", "-note_count", "display_name")[:20]
            .values("display_name", "note_count", "total_likes", "verified_count")
        )

        top_by_likes = list(
            AppUser.objects.annotate(
                total_likes=Sum("notes__like_count"),
                note_count=Count("notes"),
            )
            .filter(total_likes__gt=0)
            .order_by("-total_likes", "display_name")[:20]
            .values("display_name", "total_likes", "note_count")
        )

        return {
            "top_uploaders": top_uploaders,
            "top_by_likes": top_by_likes,
        }

    def _monthly_counts(self, queryset, date_field, since):
        return list(
            queryset.filter(**{f"{date_field}__gte": since})
            .annotate(month=TruncMonth(date_field))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

    def _weekly_counts(self, queryset, date_field, since):
        return list(
            queryset.filter(**{f"{date_field}__gte": since})
            .annotate(week=TruncWeek(date_field))
            .values("week")
            .annotate(count=Count("id"))
            .order_by("week")
            .values("week", "count")
        )


def _serialize_monthly(qs, value_key="count"):
    return [
        {"month": row["month"].strftime("%b %Y"), "value": row[value_key]}
        for row in qs
        if row.get("month")
    ]


def _serialize_weekly(qs, value_key="count"):
    return [
        {"week": row["week"].strftime("%d %b"), "value": row[value_key]}
        for row in qs
        if row.get("week")
    ]
