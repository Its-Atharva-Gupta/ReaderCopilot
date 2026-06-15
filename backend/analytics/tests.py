from unittest.mock import patch

from rest_framework.test import APITestCase

from analytics.models import CopilotQuery, NoteView
from notes.models import Chapter, Note, Subject
from users.models import AppUser


class AnalyticsApiTests(APITestCase):
    def setUp(self):
        self.staff_user = AppUser.objects.create(
            firebase_uid="staff-user",
            email="staff@example.com",
            display_name="Staff User",
            is_staff_member=True,
        )
        self.normal_user = AppUser.objects.create(
            firebase_uid="normal-user",
            email="normal@example.com",
            display_name="Normal User",
        )
        self.subject = Subject.objects.create(name="Science", class_level="8")
        self.chapter = Chapter.objects.create(
            subject=self.subject,
            number=1,
            title="Crop Production and Management",
        )
        self.note = Note.objects.create(
            uploader=self.staff_user,
            chapter=self.chapter,
            title="Analytics Note",
            description="Seed note",
            image_urls=["https://example.com/note.jpg"],
        )

    def auth_headers(self, token="valid-token"):
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    @patch("users.authentication.verify_firebase_token")
    def test_note_detail_records_note_view(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.normal_user.firebase_uid,
            "email": self.normal_user.email,
            "name": self.normal_user.display_name,
        }

        response = self.client.get(f"/api/notes/{self.note.id}/", **self.auth_headers("reader-token"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(NoteView.objects.filter(note=self.note, user=self.normal_user).count(), 1)

    @patch("users.authentication.verify_firebase_token")
    def test_record_copilot_query_creates_row(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.normal_user.firebase_uid,
            "email": self.normal_user.email,
            "name": self.normal_user.display_name,
        }

        response = self.client.post(
            "/api/notes/copilot-query/",
            {"subject_id": self.subject.id, "chapter_id": self.chapter.id},
            format="json",
            **self.auth_headers("copilot-token"),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(CopilotQuery.objects.count(), 1)
        query = CopilotQuery.objects.first()
        self.assertEqual(query.subject_id, self.subject.id)
        self.assertEqual(query.chapter_id, self.chapter.id)

    @patch("users.authentication.verify_firebase_token")
    def test_dashboard_returns_all_top_level_keys_for_authenticated_user(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.normal_user.firebase_uid,
            "email": self.normal_user.email,
            "name": self.normal_user.display_name,
        }

        response = self.client.get("/api/analytics/dashboard/", **self.auth_headers("normal-token"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.data.keys()),
            {
                "overview",
                "monthly_growth",
                "weekly_activity",
                "content",
                "engagement",
                "community",
                "copilot",
                "retention",
                "leaderboard",
            },
        )

    @patch("users.authentication.verify_firebase_token")
    def test_dashboard_returns_all_top_level_keys_for_staff(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.staff_user.firebase_uid,
            "email": self.staff_user.email,
            "name": self.staff_user.display_name,
        }

        response = self.client.get("/api/analytics/dashboard/?months=12", **self.auth_headers("staff-token"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.data.keys()),
            {
                "overview",
                "monthly_growth",
                "weekly_activity",
                "content",
                "engagement",
                "community",
                "copilot",
                "retention",
                "leaderboard",
            },
        )

    @patch("users.authentication.verify_firebase_token")
    def test_dashboard_content_and_leaderboard_use_teacher_verified_progress(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.normal_user.firebase_uid,
            "email": self.normal_user.email,
            "name": self.normal_user.display_name,
        }

        second_chapter = Chapter.objects.create(
            subject=self.subject,
            number=2,
            title="Microorganisms",
        )
        verified_uploader = AppUser.objects.create(
            firebase_uid="verified-uploader",
            email="verified-uploader@example.com",
            display_name="Verified Uploader",
        )
        Note.objects.create(
            uploader=verified_uploader,
            chapter=self.chapter,
            title="Verified Chapter 1",
            description="Done",
            image_urls=["https://example.com/verified-1.jpg"],
            is_teacher_verified=True,
        )
        Note.objects.create(
            uploader=verified_uploader,
            chapter=second_chapter,
            title="Verified Chapter 2",
            description="Done too",
            image_urls=["https://example.com/verified-2.jpg"],
            is_teacher_verified=True,
        )

        response = self.client.get("/api/analytics/dashboard/", **self.auth_headers("normal-token"))

        self.assertEqual(response.status_code, 200)
        science_row = next(
            row for row in response.data["content"]["by_subject"] if row["subject"] == "Science"
        )
        self.assertEqual(science_row["verified_chapters"], 2)
        self.assertEqual(science_row["total_chapters"], 2)
        self.assertEqual(science_row["verified_chapter_completion_pct"], 100.0)
        self.assertEqual(
            response.data["leaderboard"]["top_uploaders"][0]["display_name"],
            "Verified Uploader",
        )
