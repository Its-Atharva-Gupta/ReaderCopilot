# AGENTS.md — StudyNest Analytics Dashboard

## Overview

Add a full analytics dashboard to the existing StudyNest platform.
This is a read-only admin view showing every meaningful KPI derivable
from the existing data, plus two new tracking models added to capture
views and copilot usage.

Build this entirely on top of the existing codebase. Do not modify
any existing models, endpoints, or frontend pages.

---

## What Gets Added

**Backend:**
- 2 new Django models (`NoteView`, `CopilotQuery`)
- 1 new Django app: `analytics`
- 1 comprehensive stats endpoint: `GET /api/analytics/dashboard/`
- A lightweight middleware hook to record note views

**Frontend:**
- 1 new page: `src/pages/Dashboard.tsx`
- 1 new route: `/dashboard` (admin-only, guarded by `is_staff` flag)
- recharts for all charts (already available, no install needed)

---

# PHASE 1 — New Tracking Models

## 1.1 Create the analytics app

```bash
cd backend
python manage.py startapp analytics
```

Add `"analytics"` to `INSTALLED_APPS` in `settings.py`.

## 1.2 Models (`analytics/models.py`)

```python
from django.db import models
from users.models import AppUser
from notes.models import Note, Subject, Chapter

class NoteView(models.Model):
    """
    Recorded every time a user opens a NoteDetail page.
    One row per visit — not deduplicated, so we can compute
    unique views vs total views separately.
    """
    user = models.ForeignKey(AppUser, on_delete=models.CASCADE, related_name="note_views")
    note = models.ForeignKey(Note, on_delete=models.CASCADE, related_name="views")
    viewed_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=["viewed_at"]),
            models.Index(fields=["note", "viewed_at"]),
        ]


class CopilotQuery(models.Model):
    """
    Recorded every time a user sends a message to ReaderCopilot.
    subject is optional — populated when the user is on a NoteDetail page.
    """
    user = models.ForeignKey(AppUser, on_delete=models.CASCADE, related_name="copilot_queries")
    subject = models.ForeignKey(
        Subject, null=True, blank=True, on_delete=models.SET_NULL, related_name="copilot_queries"
    )
    chapter = models.ForeignKey(
        Chapter, null=True, blank=True, on_delete=models.SET_NULL, related_name="copilot_queries"
    )
    queried_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=["queried_at"]),
        ]
```

Run migrations:
```bash
python manage.py makemigrations analytics
python manage.py migrate
```

## 1.3 Hook NoteView recording into the existing NoteDetail endpoint

In `notes/views.py`, update `NoteDetailView` to record a view on every GET:

```python
from analytics.models import NoteView

class NoteDetailView(generics.RetrieveAPIView):
    queryset = Note.objects.select_related("uploader", "chapter__subject")
    serializer_class = NoteSerializer

    def retrieve(self, request, *args, **kwargs):
        response = super().retrieve(request, *args, **kwargs)
        # Record the view (fire and forget — don't block the response)
        NoteView.objects.create(user=request.user, note_id=kwargs["pk"])
        return response
```

## 1.4 Hook CopilotQuery recording

Add a new endpoint to the `notes` app that the frontend calls every time
a copilot message is sent from a NoteDetail page:

```python
# notes/views.py — add this view
from analytics.models import CopilotQuery

class RecordCopilotQueryView(APIView):
    """
    POST /api/notes/copilot-query/
    body: { "subject_id": 3, "chapter_id": 12 }  (both optional)
    Called by the frontend every time user sends a ReaderCopilot message.
    """
    def post(self, request):
        CopilotQuery.objects.create(
            user=request.user,
            subject_id=request.data.get("subject_id"),
            chapter_id=request.data.get("chapter_id"),
        )
        return Response({"status": "ok"})
```

Add to `notes/urls.py`:
```python
path("copilot-query/", views.RecordCopilotQueryView.as_view()),
```

In the frontend, add this call inside `ChatPanel.tsx`'s `handleSend` function,
right before the OpenRouter call:
```ts
// Fire and forget — don't await
api.recordCopilotQuery(currentSubjectId, currentChapterId);
```

Add to `api.ts`:
```ts
recordCopilotQuery: (subject_id?: number, chapter_id?: number) =>
  authFetch("/api/notes/copilot-query/", {
    method: "POST",
    body: JSON.stringify({ subject_id, chapter_id }),
  }).catch(() => {}),  // swallow errors — non-critical
```

---

# PHASE 2 — The Stats Endpoint

## `analytics/views.py`

One endpoint that returns all KPIs. The frontend calls this once on page load.
Accepts an optional `?months=6` query param (default 6, max 24).

```python
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAdminUser
from django.db.models import (
    Count, Sum, Avg, Q, F, FloatField, ExpressionWrapper
)
from django.db.models.functions import TruncMonth, TruncWeek
from django.utils import timezone
from datetime import timedelta
from users.models import AppUser
from notes.models import Note, Subject, Chapter
from social.models import Vote, Comment
from .models import NoteView, CopilotQuery


class DashboardStatsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        months = min(int(request.query_params.get("months", 6)), 24)
        since = timezone.now() - timedelta(days=30 * months)

        return Response({
            "overview":           self._overview(since),
            "monthly_growth":     self._monthly_growth(since),
            "weekly_activity":    self._weekly_activity(since),
            "content":            self._content_breakdown(),
            "engagement":         self._engagement(since),
            "community":          self._community(since),
            "copilot":            self._copilot(since),
            "retention":          self._retention(since),
            "leaderboard":        self._leaderboard(),
        })

    # ------------------------------------------------------------------ #
    # 1. OVERVIEW CARDS
    # ------------------------------------------------------------------ #
    def _overview(self, since):
        total_notes       = Note.objects.count()
        verified_notes    = Note.objects.filter(is_teacher_verified=True).count()
        total_users       = AppUser.objects.count()
        total_likes       = Vote.objects.filter(value=1).count()
        total_dislikes    = Vote.objects.filter(value=-1).count()
        total_comments    = Comment.objects.count()
        total_views       = NoteView.objects.count()
        total_copilot     = CopilotQuery.objects.count()
        new_notes_period  = Note.objects.filter(created_at__gte=since).count()
        new_users_period  = AppUser.objects.filter(created_at__gte=since).count()

        verified_pct = round(verified_notes / total_notes * 100, 1) if total_notes else 0
        like_ratio   = round(total_likes / (total_likes + total_dislikes) * 100, 1) \
                       if (total_likes + total_dislikes) else 0

        return {
            "total_notes":          total_notes,
            "total_users":          total_users,
            "total_likes":          total_likes,
            "total_dislikes":       total_dislikes,
            "total_comments":       total_comments,
            "total_views":          total_views,
            "total_copilot_queries": total_copilot,
            "teacher_verified_pct": verified_pct,
            "like_ratio_pct":       like_ratio,
            "new_notes_this_period":  new_notes_period,
            "new_users_this_period":  new_users_period,
        }

    # ------------------------------------------------------------------ #
    # 2. MONTHLY GROWTH (line charts)
    # ------------------------------------------------------------------ #
    def _monthly_growth(self, since):
        def monthly(qs, date_field):
            return list(
                qs.filter(**{f"{date_field}__gte": since})
                  .annotate(month=TruncMonth(date_field))
                  .values("month")
                  .annotate(count=Count("id"))
                  .order_by("month")
                  .values("month", "count")
            )

        notes_per_month    = monthly(Note.objects, "created_at")
        users_per_month    = monthly(AppUser.objects, "created_at")
        likes_per_month    = monthly(Vote.objects.filter(value=1), "created_at") \
                             if hasattr(Vote, 'created_at') \
                             else []   # Vote model needs created_at — see note below
        comments_per_month = monthly(Comment.objects, "created_at")
        views_per_month    = monthly(NoteView.objects, "viewed_at")
        copilot_per_month  = monthly(CopilotQuery.objects, "queried_at")

        # Monthly verified note rate
        verified_per_month = list(
            Note.objects.filter(created_at__gte=since, is_teacher_verified=True)
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

        # Average images per note per month
        avg_images_per_month = list(
            Note.objects.filter(created_at__gte=since)
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(avg_images=Avg(
                ExpressionWrapper(
                    # JSONField length approximation — count commas in JSON array
                    # This works for PostgreSQL; for exact count use a custom annotation
                    F("like_count") * 0 + 1,  # placeholder — see implementation note
                    output_field=FloatField()
                )
            ))
            .order_by("month")
        )
        # IMPLEMENTATION NOTE: image_urls is a JSONField (list).
        # Use raw SQL for exact image count per note per month:
        # SELECT DATE_TRUNC('month', created_at), AVG(jsonb_array_length(image_urls))
        # FROM notes_note GROUP BY 1 ORDER BY 1;
        # Use django.db.models.expressions.RawSQL for this specific aggregation.

        return {
            "notes":        _serialize_monthly(notes_per_month),
            "users":        _serialize_monthly(users_per_month),
            "likes":        _serialize_monthly(likes_per_month),
            "comments":     _serialize_monthly(comments_per_month),
            "views":        _serialize_monthly(views_per_month),
            "copilot":      _serialize_monthly(copilot_per_month),
            "verified":     _serialize_monthly(verified_per_month),
        }

    # ------------------------------------------------------------------ #
    # 3. WEEKLY ACTIVITY (for exam season spike detection)
    # ------------------------------------------------------------------ #
    def _weekly_activity(self, since):
        def weekly(qs, date_field):
            return list(
                qs.filter(**{f"{date_field}__gte": since})
                  .annotate(week=TruncWeek(date_field))
                  .values("week")
                  .annotate(count=Count("id"))
                  .order_by("week")
                  .values("week", "count")
            )

        return {
            "notes":    _serialize_weekly(weekly(Note.objects, "created_at")),
            "views":    _serialize_weekly(weekly(NoteView.objects, "viewed_at")),
            "copilot":  _serialize_weekly(weekly(CopilotQuery.objects, "queried_at")),
            "comments": _serialize_weekly(weekly(Comment.objects, "created_at")),
        }

    # ------------------------------------------------------------------ #
    # 4. CONTENT BREAKDOWN
    # ------------------------------------------------------------------ #
    def _content_breakdown(self):
        # Notes by class level
        by_class = list(
            Note.objects.values(class_level=F("chapter__subject__class_level"))
            .annotate(count=Count("id"))
            .order_by("class_level")
        )

        # Notes by subject (top 15)
        by_subject = list(
            Note.objects.values(subject=F("chapter__subject__name"))
            .annotate(
                count=Count("id"),
                verified=Count("id", filter=Q(is_teacher_verified=True)),
                total_likes=Sum("like_count"),
            )
            .order_by("-count")[:15]
        )

        # Chapter coverage: chapters with note count (all chapters)
        chapter_coverage = list(
            Chapter.objects.annotate(
                note_count=Count("notes"),
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
            .values("title", "number", "subject_name", "class_level", "note_count")
            .order_by("class_level", "subject_name", "number")
        )

        # Chapters with zero notes (library gaps)
        uncovered_chapters = list(
            Chapter.objects.annotate(note_count=Count("notes"))
            .filter(note_count=0)
            .values(
                "title", "number",
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
            .order_by("class_level", "subject_name", "number")
        )

        # Teacher verified breakdown by subject
        verified_by_subject = list(
            Note.objects.filter(is_teacher_verified=True)
            .values(subject=F("chapter__subject__name"))
            .annotate(verified_count=Count("id"))
            .order_by("-verified_count")[:10]
        )

        return {
            "by_class":             by_class,
            "by_subject":           by_subject,
            "chapter_coverage":     chapter_coverage,
            "uncovered_chapters":   uncovered_chapters,
            "verified_by_subject":  verified_by_subject,
        }

    # ------------------------------------------------------------------ #
    # 5. ENGAGEMENT
    # ------------------------------------------------------------------ #
    def _engagement(self, since):
        # Monthly active users (had at least one note view)
        mau_per_month = list(
            NoteView.objects.filter(viewed_at__gte=since)
            .annotate(month=TruncMonth("viewed_at"))
            .values("month")
            .annotate(active_users=Count("user", distinct=True))
            .order_by("month")
            .values("month", "active_users")
        )

        # Average likes per note (all time)
        avg_likes = Note.objects.aggregate(avg=Avg("like_count"))["avg"] or 0

        # Average views per note
        avg_views = NoteView.objects.values("note").annotate(
            c=Count("id")
        ).aggregate(avg=Avg("c"))["avg"] or 0

        # View-to-like conversion rate per note
        # (what % of people who view a note also like it)
        notes_with_both = Note.objects.annotate(
            view_count=Count("views")
        ).filter(view_count__gt=0).aggregate(
            avg_conversion=Avg(
                ExpressionWrapper(
                    F("like_count") * 100.0 / F("view_count"),
                    output_field=FloatField()
                )
            )
        )
        conversion_rate = round(notes_with_both["avg_conversion"] or 0, 1)

        # Notes with most views (top 10)
        most_viewed = list(
            Note.objects.annotate(view_count=Count("views"))
            .order_by("-view_count")[:10]
            .values("id", "title", "view_count", "like_count",
                    subject=F("chapter__subject__name"))
        )

        # Most liked notes (top 10)
        most_liked = list(
            Note.objects.order_by("-like_count")[:10]
            .values("id", "title", "like_count", "dislike_count",
                    "is_teacher_verified",
                    uploader=F("uploader__display_name"),
                    subject=F("chapter__subject__name"))
        )

        # Most commented notes (top 10)
        most_commented = list(
            Note.objects.annotate(comment_count=Count("comments"))
            .order_by("-comment_count")[:10]
            .values("id", "title", "comment_count",
                    subject=F("chapter__subject__name"))
        )

        # Most commented chapters (top 10) — signals where students struggle
        most_commented_chapters = list(
            Chapter.objects.annotate(
                comment_count=Count("notes__comments")
            )
            .order_by("-comment_count")[:10]
            .values(
                "title", "number", "comment_count",
                subject_name=F("subject__name"),
                class_level=F("subject__class_level"),
            )
        )

        # Comments with replies vs without
        total_top_level = Comment.objects.filter(parent__isnull=True).count()
        with_replies    = Comment.objects.filter(
            parent__isnull=True, replies__isnull=False
        ).distinct().count()
        reply_rate = round(with_replies / total_top_level * 100, 1) if total_top_level else 0

        # Avg comment length (proxy for discussion quality)
        avg_comment_length = Comment.objects.aggregate(
            avg=Avg(ExpressionWrapper(
                # Postgres: LENGTH(content)
                # Use RawSQL for exact char count
                F("id") * 0 + 100,  # placeholder — use RawSQL in implementation
                output_field=FloatField()
            ))
        )

        return {
            "mau_per_month":            _serialize_monthly(mau_per_month, value_key="active_users"),
            "avg_likes_per_note":       round(avg_likes, 2),
            "avg_views_per_note":       round(avg_views, 2),
            "view_to_like_conversion":  conversion_rate,
            "most_viewed_notes":        most_viewed,
            "most_liked_notes":         most_liked,
            "most_commented_notes":     most_commented,
            "most_commented_chapters":  most_commented_chapters,
            "comment_reply_rate_pct":   reply_rate,
        }

    # ------------------------------------------------------------------ #
    # 6. COMMUNITY
    # ------------------------------------------------------------------ #
    def _community(self, since):
        # New signups per month
        signups_per_month = list(
            AppUser.objects.filter(created_at__gte=since)
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

        # Invite code usage rate (how fast are invites being consumed)
        from users.models import InviteCode
        total_codes = InviteCode.objects.count()
        used_codes  = InviteCode.objects.filter(used_by__isnull=False).count()
        invite_usage_pct = round(used_codes / total_codes * 100, 1) if total_codes else 0

        # Users who have never uploaded (lurkers)
        lurker_count = AppUser.objects.annotate(
            note_count=Count("notes")
        ).filter(note_count=0).count()
        total_users = AppUser.objects.count()
        lurker_pct = round(lurker_count / total_users * 100, 1) if total_users else 0

        # Users who uploaded in both the last period and the previous period (retention proxy)
        half = since + (timezone.now() - since) / 2
        uploaders_first_half  = set(
            Note.objects.filter(created_at__gte=since, created_at__lt=half)
            .values_list("uploader_id", flat=True).distinct()
        )
        uploaders_second_half = set(
            Note.objects.filter(created_at__gte=half)
            .values_list("uploader_id", flat=True).distinct()
        )
        retained = len(uploaders_first_half & uploaders_second_half)
        uploader_retention_pct = round(
            retained / len(uploaders_first_half) * 100, 1
        ) if uploaders_first_half else 0

        return {
            "signups_per_month":       _serialize_monthly(signups_per_month),
            "invite_usage_pct":        invite_usage_pct,
            "total_invites":           total_codes,
            "used_invites":            used_codes,
            "lurker_pct":              lurker_pct,
            "lurker_count":            lurker_count,
            "uploader_retention_pct":  uploader_retention_pct,
        }

    # ------------------------------------------------------------------ #
    # 7. READERCOPILOT
    # ------------------------------------------------------------------ #
    def _copilot(self, since):
        total_queries = CopilotQuery.objects.count()
        total_users   = AppUser.objects.count()
        avg_queries_per_user = round(total_queries / total_users, 2) if total_users else 0

        # Most queried subjects
        most_queried_subjects = list(
            CopilotQuery.objects.filter(subject__isnull=False)
            .values(subject_name=F("subject__name"))
            .annotate(query_count=Count("id"))
            .order_by("-query_count")[:10]
        )

        # Most queried chapters
        most_queried_chapters = list(
            CopilotQuery.objects.filter(chapter__isnull=False)
            .values(
                chapter_title=F("chapter__title"),
                chapter_number=F("chapter__number"),
                subject_name=F("chapter__subject__name"),
            )
            .annotate(query_count=Count("id"))
            .order_by("-query_count")[:10]
        )

        # Copilot queries per month (already in monthly_growth, repeated here for section grouping)
        queries_per_month = list(
            CopilotQuery.objects.filter(queried_at__gte=since)
            .annotate(month=TruncMonth("queried_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
            .values("month", "count")
        )

        # Users who used copilot at least once
        copilot_adoption = CopilotQuery.objects.values("user").distinct().count()
        copilot_adoption_pct = round(copilot_adoption / total_users * 100, 1) if total_users else 0

        return {
            "total_queries":           total_queries,
            "avg_queries_per_user":    avg_queries_per_user,
            "copilot_adoption_pct":    copilot_adoption_pct,
            "most_queried_subjects":   most_queried_subjects,
            "most_queried_chapters":   most_queried_chapters,
            "queries_per_month":       _serialize_monthly(queries_per_month),
        }

    # ------------------------------------------------------------------ #
    # 8. RETENTION
    # ------------------------------------------------------------------ #
    def _retention(self, since):
        """
        For each month M in the window:
        - cohort_size: users who signed up in month M
        - returned_next_month: of those, how many had a note view in month M+1
        """
        from django.db.models.functions import TruncMonth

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
            next_month_end   = (next_month_start + timedelta(days=32)).replace(day=1)

            # Users from this cohort who had any view in the next month
            retained = NoteView.objects.filter(
                viewed_at__gte=next_month_start,
                viewed_at__lt=next_month_end,
                user__created_at__gte=month,
                user__created_at__lt=next_month_start,
            ).values("user").distinct().count()

            size = cohort["cohort_size"]
            result.append({
                "month": month.strftime("%b %Y"),
                "cohort_size": size,
                "retained": retained,
                "retention_pct": round(retained / size * 100, 1) if size else 0,
            })

        return result

    # ------------------------------------------------------------------ #
    # 9. LEADERBOARD (all-time, for the dashboard table)
    # ------------------------------------------------------------------ #
    def _leaderboard(self):
        top_uploaders = list(
            AppUser.objects.annotate(
                note_count=Count("notes"),
                total_likes=Sum("notes__like_count"),
                verified_count=Count("notes", filter=Q(notes__is_teacher_verified=True)),
            )
            .order_by("-note_count")[:20]
            .values("display_name", "note_count", "total_likes", "verified_count")
        )

        top_by_likes = list(
            AppUser.objects.annotate(
                total_likes=Sum("notes__like_count"),
                note_count=Count("notes"),
            )
            .filter(total_likes__gt=0)
            .order_by("-total_likes")[:20]
            .values("display_name", "total_likes", "note_count")
        )

        return {
            "top_uploaders": top_uploaders,
            "top_by_likes":  top_by_likes,
        }


# ------------------------------------------------------------------ #
# Helpers
# ------------------------------------------------------------------ #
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
```

## `analytics/urls.py`

```python
from django.urls import path
from .views import DashboardStatsView

urlpatterns = [
    path("dashboard/", DashboardStatsView.as_view()),
]
```

Add to `backend/urls.py`:
```python
path("api/analytics/", include("analytics.urls")),
```

## Add `created_at` to Vote model

The `Vote` model in `social/models.py` needs a `created_at` field for
monthly likes tracking. Add it now:

```python
created_at = models.DateTimeField(auto_now_add=True, null=True)
```

Run `makemigrations social` + `migrate`.

---

# PHASE 3 — Add `is_staff` to AppUser

The dashboard is admin-only. Add a flag to the user model:

```python
# users/models.py — add to AppUser
is_staff_member = models.BooleanField(default=False)
```

Set `is_staff_member = True` manually in Django admin for your account.

Add to `api.ts`:
```ts
me: () => authFetch("/api/users/me/"),
// me() now returns { display_name, email, is_staff_member }
```

Update `MeView` in `users/views.py` to include `is_staff_member` in the response.

In `useAuthStore.ts`, store `isStaff: boolean` and set it from the `me()` response.

Guard the route in `App.tsx`:
```tsx
<Route path="/dashboard" element={
  <ProtectedRoute requireStaff>
    <Dashboard />
  </ProtectedRoute>
} />
```

`ProtectedRoute` checks `isStaff` and redirects to `/` if false.

---

# PHASE 4 — Frontend Dashboard Page

## Add to `api.ts`

```ts
getDashboardStats: (months = 6) =>
  authFetch(`/api/analytics/dashboard/?months=${months}`),
```

## Dashboard Layout (`src/pages/Dashboard.tsx`)

Use recharts. Import at the top:
```ts
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from "recharts";
```

### Layout structure (top to bottom):

```
┌─────────────────────────────────────────────────────┐
│  Header: "StudyNest Analytics"   [6M] [12M] [24M]  │  ← month range toggle
├─────────────────────────────────────────────────────┤
│  SECTION 1: Overview Cards (2 rows of 5)            │
├─────────────────────────────────────────────────────┤
│  SECTION 2: Monthly Growth (3 line charts, 2-col)   │
├─────────────────────────────────────────────────────┤
│  SECTION 3: Weekly Activity (1 wide line chart)     │
├─────────────────────────────────────────────────────┤
│  SECTION 4: Content Breakdown (bar charts + table)  │
├─────────────────────────────────────────────────────┤
│  SECTION 5: Engagement (tables + charts)            │
├─────────────────────────────────────────────────────┤
│  SECTION 6: Community Health (cards + pie)          │
├─────────────────────────────────────────────────────┤
│  SECTION 7: ReaderCopilot (line + bar)              │
├─────────────────────────────────────────────────────┤
│  SECTION 8: Retention (bar chart)                   │
├─────────────────────────────────────────────────────┤
│  SECTION 9: Leaderboard (two side-by-side tables)   │
└─────────────────────────────────────────────────────┘
```

---

## Section 1 — Overview Cards

Render 10 stat cards in a 5-column grid. Each card has:
- A label (string)
- A large number (the KPI value)
- A small subtitle

| Card | Value | Subtitle |
|---|---|---|
| Total Notes | `overview.total_notes` | `+{new_notes_this_period} this period` |
| Total Users | `overview.total_users` | `+{new_users_this_period} this period` |
| Total Likes | `overview.total_likes` | `{overview.like_ratio_pct}% positive` |
| Total Views | `overview.total_views` | across all notes |
| Copilot Queries | `overview.total_copilot_queries` | — |
| Teacher Verified | `overview.teacher_verified_pct}%` | of all notes |
| Total Comments | `overview.total_comments` | — |
| Total Dislikes | `overview.total_dislikes` | — |
| Like Ratio | `{overview.like_ratio_pct}%` | positive votes |
| New This Period | `overview.new_notes_this_period` | notes uploaded |

Card style: `bg-gray-800 rounded-xl p-4`, large number in `text-3xl font-bold text-white`,
label in `text-xs text-gray-400 uppercase tracking-wide`.

---

## Section 2 — Monthly Growth Line Charts

Six `LineChart` components in a 2×3 grid. Each uses `ResponsiveContainer width="100%" height={220}`.
All use the same color scheme: `stroke="#3b82f6"` (blue) for primary line.

| Chart title | Data source | Y-axis label |
|---|---|---|
| Notes Uploaded | `monthly_growth.notes` | Notes |
| New Users | `monthly_growth.users` | Users |
| Likes Given | `monthly_growth.likes` | Likes |
| Comments Posted | `monthly_growth.comments` | Comments |
| Note Views | `monthly_growth.views` | Views |
| Copilot Queries | `monthly_growth.copilot` | Queries |

Each data point shape: `{ month: "Jan 2026", value: 42 }`.
X-axis dataKey: `"month"`. Y-axis dataKey: `"value"`.

---

## Section 3 — Weekly Activity (Exam Season Detector)

One wide `LineChart` with 4 lines overlaid, each a different color:

| Line | Data | Color |
|---|---|---|
| Note Views | `weekly_activity.views` | `#3b82f6` blue |
| Notes Uploaded | `weekly_activity.notes` | `#22c55e` green |
| Comments | `weekly_activity.comments` | `#f59e0b` amber |
| Copilot Queries | `weekly_activity.copilot` | `#a855f7` purple |

Title: **"Weekly Activity — Exam Season Detector"**
Subtitle: `"Spikes indicate exam preparation periods"`
Height: 280px. Show Legend.

---

## Section 4 — Content Breakdown

**4a. Notes by Class Level** — horizontal `BarChart`
- X: class level label ("Class 9", "Class 10", etc.)
- Y: note count
- Color: `#3b82f6`

**4b. Notes by Subject (Top 15)** — horizontal `BarChart`
- Y-axis: subject name
- X-axis: count
- Two bars per subject: total notes (blue) + verified notes (green)
- Sort by total count descending

**4c. Chapter Coverage Table**
- Columns: Class | Subject | Chapter | Notes Count
- Rows sorted by class then subject then chapter number
- Color-code the Notes Count cell:
  - 0 notes → `text-red-400` (gap in library)
  - 1–2 notes → `text-yellow-400`
  - 3+ notes → `text-green-400`
- Show "Library Gaps" count below table:
  `{content.uncovered_chapters.length} chapters have no notes yet`

**4d. Teacher Verified by Subject** — `BarChart`
- Top 10 subjects by verified note count
- Color: `#22c55e` green

---

## Section 5 — Engagement

**5a. Monthly Active Users** — `LineChart`
- Data: `engagement.mau_per_month`
- Single line, blue

**5b. Key Engagement Metrics** — 3 stat cards in a row:
- Avg Likes per Note: `engagement.avg_likes_per_note`
- Avg Views per Note: `engagement.avg_views_per_note`
- View→Like Conversion: `engagement.view_to_like_conversion}%`

**5c. Most Viewed Notes** — table, 10 rows
- Columns: Title | Subject | Views | Likes

**5d. Most Liked Notes** — table, 10 rows
- Columns: Title | Uploader | Likes | Dislikes | ✓ (verified badge)

**5e. Most Commented Chapters** — table, 10 rows
- Columns: Chapter | Subject | Class | Comments
- Subtitle: "High comment count = students struggling here"

**5f. Comment Reply Rate** — single stat card
- `engagement.comment_reply_rate_pct}%` of top-level comments received a reply

---

## Section 6 — Community Health

**6a. Signups per Month** — `LineChart`
- Data: `community.signups_per_month`

**6b. Community Health Cards** — row of 4:
- Invite Usage: `{community.used_invites} / {community.total_invites} codes used ({community.invite_usage_pct}%)`
- Lurker Rate: `{community.lurker_pct}%` of users never uploaded
- Lurkers: `{community.lurker_count}` accounts
- Uploader Retention: `{community.uploader_retention_pct}%` uploaded in both halves of the period

**6c. Uploader vs Lurker Pie Chart** — `PieChart`
- Two segments: Uploaders (green) vs Lurkers (gray)
- Values derived from `lurker_count` and `total_users - lurker_count`

---

## Section 7 — ReaderCopilot

**7a. Copilot Stats Cards** — row of 3:
- Total Queries: `copilot.total_queries`
- Avg Queries per User: `copilot.avg_queries_per_user`
- Adoption Rate: `{copilot.copilot_adoption_pct}%` of users ever used it

**7b. Most Queried Subjects** — horizontal `BarChart`
- Y: subject name
- X: query count
- Color: `#a855f7` purple
- Title: "Where students need the most help"

**7c. Most Queried Chapters** — table, 10 rows
- Columns: Chapter | Subject | Class | Queries

---

## Section 8 — Retention Cohort Chart

`BarChart` with two bars per month:
- Cohort size (gray)
- Retained users (blue)
- Line overlay (right Y-axis): retention % (orange)

This requires a `ComposedChart` from recharts:
```ts
import { ComposedChart, Bar, Line, ... } from "recharts";
```

Data: `retention` array — each item has `{ month, cohort_size, retained, retention_pct }`.

Title: **"Monthly Retention — Did they come back?"**

---

## Section 9 — All-Time Leaderboard

Two tables side by side:

**Left: Top Uploaders**
| Rank | Name | Notes | Likes | Verified |
|---|---|---|---|---|
| 1 | ... | 42 | 310 | 8 ✓ |

Data: `leaderboard.top_uploaders`

**Right: Top by Likes**
| Rank | Name | Total Likes | Notes |
|---|---|---|---|
| 1 | ... | 310 | 42 |

Data: `leaderboard.top_by_likes`

---

## Navigation

Add a "Dashboard" link to the main nav that appears **only if `isStaff` is true**.

---

# Build Order

1. Add `created_at` to `Vote` model → `makemigrations social` → `migrate`
2. Add `is_staff_member` to `AppUser` → `makemigrations users` → `migrate`
3. Create `analytics` app → models → `makemigrations analytics` → `migrate`
4. Hook `NoteView` recording into `NoteDetailView`
5. Add `RecordCopilotQueryView` + wire into `notes/urls.py`
6. Write `analytics/views.py` (stats endpoint)
7. Wire `analytics/urls.py` into `backend/urls.py`
8. Update `users/views.py` MeView to return `is_staff_member`
9. Update `useAuthStore.ts` to store `isStaff`
10. Add `getDashboardStats` to `api.ts`
11. Add `recordCopilotQuery` to `api.ts`
12. Hook `recordCopilotQuery` call into `ChatPanel.tsx`'s send handler
13. Build `src/pages/Dashboard.tsx` section by section (top to bottom)
14. Add dashboard route + staff guard to `App.tsx`
15. Add conditional Dashboard link to nav

---

# Verification Checklist

- [ ] `GET /api/analytics/dashboard/` returns all 9 top-level keys
- [ ] `GET /api/analytics/dashboard/?months=12` returns 12 months of data
- [ ] Non-staff users get 403 on the stats endpoint
- [ ] Opening a note records a `NoteView` row
- [ ] Sending a copilot message records a `CopilotQuery` row
- [ ] Overview cards show correct totals
- [ ] Monthly growth charts render with correct months on X-axis
- [ ] Weekly activity chart shows all 4 lines
- [ ] Chapter coverage table color-codes zero-note chapters in red
- [ ] Retention chart renders with both bars and the % line
- [ ] Leaderboard tables rank correctly
- [ ] Dashboard link is invisible to non-staff users