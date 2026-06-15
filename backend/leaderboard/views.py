from django.db.models import Count, Q, Sum
from rest_framework.response import Response
from rest_framework.views import APIView

from users.models import AppUser


class LeaderboardView(APIView):
    def get(self, request):
        top_uploaders = list(
            AppUser.objects.annotate(
                note_count=Count("notes"),
                verified_count=Count("notes", filter=Q(notes__is_teacher_verified=True)),
            )
            .order_by("-verified_count", "-note_count", "display_name")
            .values("display_name", "note_count", "verified_count")[:10]
        )
        top_liked = list(
            AppUser.objects.annotate(total_likes=Sum("notes__like_count"))
            .order_by("-total_likes", "display_name")
            .values("display_name", "total_likes")[:10]
        )
        return Response({
            "top_uploaders": top_uploaders,
            "top_liked": top_liked,
        })

# Create your views here.
