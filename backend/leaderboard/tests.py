from unittest.mock import patch

from rest_framework.test import APITestCase

from notes.models import Chapter, Note, Subject
from users.models import AppUser


class LeaderboardApiTests(APITestCase):
    def setUp(self):
        self.user = AppUser.objects.create(
            firebase_uid="firebase-leaderboard",
            email="leader@example.com",
            display_name="Leaderboard User",
        )
        self.verified_user = AppUser.objects.create(
            firebase_uid="firebase-verified",
            email="verified@example.com",
            display_name="Verified Leader",
        )
        subject = Subject.objects.create(name="English", class_level="8")
        chapter = Chapter.objects.create(subject=subject, number=1, title="Poetry")
        Note.objects.create(
            uploader=self.user,
            chapter=chapter,
            title="Poetry Notes",
            image_urls=["https://example.com/poetry.jpg"],
            like_count=5,
        )
        Note.objects.create(
            uploader=self.verified_user,
            chapter=chapter,
            title="Verified Poetry Notes",
            image_urls=["https://example.com/verified-poetry.jpg"],
            like_count=2,
            is_teacher_verified=True,
        )

    @patch("users.authentication.verify_firebase_token")
    def test_leaderboard_returns_rankings(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.get(
            "/api/leaderboard/",
            HTTP_AUTHORIZATION="Bearer valid-token",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["top_uploaders"][0]["display_name"], "Verified Leader")
        self.assertEqual(response.data["top_uploaders"][0]["verified_count"], 1)
        self.assertEqual(response.data["top_liked"][0]["total_likes"], 5)

# Create your tests here.
