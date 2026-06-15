from django.core.files.uploadedfile import SimpleUploadedFile
from unittest.mock import patch

from rest_framework.test import APITestCase

from notes.models import Chapter, Note, Subject
from users.models import AppUser


class NotesApiTests(APITestCase):
    def setUp(self):
        self.user = AppUser.objects.create(
            firebase_uid="firebase-notes",
            email="notes@example.com",
            display_name="Notes User",
        )
        self.other_user = AppUser.objects.create(
            firebase_uid="firebase-notes-2",
            email="other-notes@example.com",
            display_name="Other Notes User",
        )
        self.subject = Subject.objects.create(name="Science", class_level="9")
        self.chapter = Chapter.objects.create(
            subject=self.subject,
            number=1,
            title="Matter in Our Surroundings",
        )
        self.note = Note.objects.create(
            uploader=self.user,
            chapter=self.chapter,
            title="Chapter 1 Notes",
            description="Important points",
            image_urls=["https://example.com/note-1.jpg"],
        )

    def auth_headers(self):
        return {"HTTP_AUTHORIZATION": "Bearer valid-token"}

    def other_auth_headers(self):
        return {"HTTP_AUTHORIZATION": "Bearer other-valid-token"}

    @patch("users.authentication.verify_firebase_token")
    def test_notes_list_returns_notes(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.get("/api/notes/", **self.auth_headers())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["title"], "Chapter 1 Notes")

    @patch("notes.views.has_red_pen")
    @patch("notes.views.build_pdf_from_image_urls")
    @patch("notes.views.red_pen_check_enabled")
    @patch("users.authentication.verify_firebase_token")
    def test_note_create_runs_red_pen_detection(
        self,
        mock_verify,
        mock_red_pen_check_enabled,
        mock_build_pdf,
        mock_red_pen,
    ):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }
        mock_red_pen_check_enabled.return_value = True
        mock_red_pen.return_value = True
        mock_build_pdf.return_value = b"%PDF-1.4 fake pdf bytes"

        response = self.client.post(
            "/api/notes/",
            {
                "chapter_id": self.chapter.id,
                "title": "Verified Note",
                "description": "Teacher checked this",
                "image_urls": ["https://example.com/verified.jpg"],
            },
            format="json",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["is_teacher_verified"])
        self.assertIn("/media/notes/", response.data["pdf_url"])

    @patch("users.authentication.verify_firebase_token")
    def test_other_user_cannot_upload_when_teacher_verified_note_exists_for_chapter(self, mock_verify):
        self.note.is_teacher_verified = True
        self.note.save(update_fields=["is_teacher_verified"])

        mock_verify.return_value = {
            "uid": self.other_user.firebase_uid,
            "email": self.other_user.email,
            "name": self.other_user.display_name,
        }

        response = self.client.post(
            "/api/notes/",
            {
                "chapter_id": self.chapter.id,
                "title": "Another Chapter 1 Note",
                "description": "Trying to upload duplicate topic",
                "image_urls": ["https://example.com/other-note.jpg"],
            },
            format="json",
            **self.other_auth_headers(),
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("teacher-verified note already exists", response.data["chapter_id"][0].lower())

    @patch("users.authentication.verify_firebase_token")
    def test_same_user_cannot_upload_when_teacher_verified_note_exists_for_chapter(self, mock_verify):
        self.note.is_teacher_verified = True
        self.note.save(update_fields=["is_teacher_verified"])

        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.post(
            "/api/notes/",
            {
                "chapter_id": self.chapter.id,
                "title": "Same Uploader Duplicate",
                "description": "Trying to upload after lock",
                "image_urls": ["https://example.com/same-user-note.jpg"],
            },
            format="json",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("this topic is locked", response.data["chapter_id"][0].lower())

    @patch("notes.views.run_ocr")
    @patch("users.authentication.verify_firebase_token")
    def test_note_ocr_returns_transcribed_text(self, mock_verify, mock_ocr):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }
        mock_ocr.return_value = "Transcribed note text"

        response = self.client.post(
            f"/api/notes/{self.note.id}/ocr/",
            {"image_url": "https://example.com/note-1.jpg"},
            format="json",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["text"], "Transcribed note text")

    @patch("users.authentication.verify_firebase_token")
    def test_note_image_upload_returns_local_media_url(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }
        upload = SimpleUploadedFile("note.png", b"fake-image-bytes", content_type="image/png")

        response = self.client.post(
            "/api/notes/upload/",
            {"file": upload},
            format="multipart",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 201)
        self.assertIn("/media/notes/", response.data["url"])

    @patch("users.authentication.verify_firebase_token")
    def test_note_owner_can_delete_note(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        response = self.client.delete(
            f"/api/notes/{self.note.id}/",
            **self.auth_headers(),
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(Note.objects.filter(id=self.note.id).exists())

    @patch("users.authentication.verify_firebase_token")
    def test_other_user_cannot_delete_note(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.other_user.firebase_uid,
            "email": self.other_user.email,
            "name": self.other_user.display_name,
        }

        response = self.client.delete(
            f"/api/notes/{self.note.id}/",
            **self.other_auth_headers(),
        )

        self.assertEqual(response.status_code, 403)
        self.assertTrue(Note.objects.filter(id=self.note.id).exists())

# Create your tests here.
