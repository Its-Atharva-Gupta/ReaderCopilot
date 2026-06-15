from unittest.mock import patch

from analytics.models import CopilotQuery, NoteView
from notes.models import Chapter, Note, Subject
from social.models import Comment
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from .models import AppUser, InviteCode


class UserApiTests(APITestCase):
    def setUp(self):
        InviteCode.objects.create(code="ALPHA123")
        self.user = AppUser.objects.create(
            firebase_uid="firebase-user-1",
            email="student@example.com",
            display_name="Student One",
            username="student_one",
        )
        subject = Subject.objects.create(name="Science", class_level="8")
        chapter = Chapter.objects.create(subject=subject, number=1, title="Crop Production")
        self.note = Note.objects.create(
            uploader=self.user,
            chapter=chapter,
            title="Science Note",
            image_urls=["https://example.com/note.jpg"],
            like_count=7,
            dislike_count=2,
            is_teacher_verified=True,
        )
        other_user = AppUser.objects.create(
            firebase_uid="firebase-user-2",
            email="reader@example.com",
            display_name="Reader User",
            username="reader_user",
        )
        Comment.objects.create(user=other_user, note=self.note, content="Helpful note")
        NoteView.objects.create(user=other_user, note=self.note)
        CopilotQuery.objects.create(user=self.user, subject=subject, chapter=chapter)

    def auth_headers(self, token="valid-token"):
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    def test_me_requires_valid_token(self):
        response = self.client.get("/api/users/me/")
        self.assertEqual(response.status_code, 401)

    @patch("users.views.verify_firebase_token")
    def test_register_accepts_valid_token_and_invite_code(self, mock_verify):
        mock_verify.return_value = {
            "uid": "firebase-123",
            "email": "fresh-student@example.com",
            "name": "Student One",
        }

        response = self.client.post(
            "/api/users/register/",
            {"id_token": "valid-token", "invite_code": "ALPHA123"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "registered")
        self.assertTrue(AppUser.objects.filter(firebase_uid="firebase-123").exists())
        self.assertTrue(InviteCode.objects.get(code="ALPHA123").is_used)

    @patch("users.authentication.verify_firebase_token")
    def test_me_returns_authenticated_user(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        self.user.is_staff_member = True
        self.user.save(update_fields=["is_staff_member"])

        response = self.client.get("/api/users/me/", **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["email"], "student@example.com")
        self.assertTrue(response.data["is_staff_member"])
        self.assertEqual(response.data["mention_handle"], "student")
        self.assertEqual(response.data["username"], "student_one")

    @patch("users.authentication.verify_firebase_token")
    def test_mentionable_returns_matching_users(self, mock_verify):
        user = AppUser.objects.create(
            firebase_uid="firebase-search",
            email="helper.student@example.com",
            display_name="Helper Student",
        )
        mock_verify.return_value = {
            "uid": user.firebase_uid,
            "email": user.email,
            "name": user.display_name,
        }

        response = self.client.get("/api/users/mentionable/?q=helper", **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["handle"], "helper_student")

    @patch("users.authentication.verify_firebase_token")
    def test_profile_returns_profile_stats_and_notes(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.get("/api/users/profile/", **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["profile"]["username"], "student_one")
        self.assertEqual(response.data["stats"]["likes_received"], 7)
        self.assertEqual(response.data["stats"]["teacher_verified_notes"], 1)
        self.assertEqual(response.data["stats"]["copilot_queries"], 1)
        self.assertEqual(len(response.data["notes"]), 1)

    @patch("users.authentication.verify_firebase_token")
    def test_profile_patch_updates_display_name_and_username(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.patch(
            "/api/users/profile/",
            {"display_name": "Student Prime", "username": "student_prime"},
            format="json",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.display_name, "Student Prime")
        self.assertEqual(self.user.username, "student_prime")

    @patch("users.authentication.verify_firebase_token")
    def test_profile_picture_upload_returns_media_url(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }
        upload = SimpleUploadedFile("avatar.png", b"avatar-bytes", content_type="image/png")

        response = self.client.post(
            "/api/users/profile-picture/",
            {"file": upload},
            format="multipart",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 201)
        self.assertIn("/media/profiles/", response.data["url"])

# Create your tests here.
