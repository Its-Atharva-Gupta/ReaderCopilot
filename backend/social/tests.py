from unittest.mock import patch

from rest_framework.test import APITestCase

from notes.models import Chapter, Note, Subject
from social.models import Comment
from users.models import AppUser


class SocialApiTests(APITestCase):
    def setUp(self):
        self.user = AppUser.objects.create(
            firebase_uid="firebase-social",
            email="social@example.com",
            display_name="Social User",
        )
        self.second_user = AppUser.objects.create(
            firebase_uid="firebase-social-2",
            email="helper.student@example.com",
            display_name="Helper Student",
        )
        subject = Subject.objects.create(name="Maths", class_level="9")
        chapter = Chapter.objects.create(subject=subject, number=1, title="Numbers")
        self.note = Note.objects.create(
            uploader=self.user,
            chapter=chapter,
            title="Math Notes",
            image_urls=["https://example.com/math.jpg"],
        )

    def auth_headers(self):
        return {"HTTP_AUTHORIZATION": "Bearer valid-token"}

    @patch("users.authentication.verify_firebase_token")
    def test_vote_toggle_behaviour(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        first = self.client.post(
            f"/api/social/notes/{self.note.id}/vote/",
            {"value": 1},
            format="json",
            **self.auth_headers(),
        )
        second = self.client.post(
            f"/api/social/notes/{self.note.id}/vote/",
            {"value": 1},
            format="json",
            **self.auth_headers(),
        )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data["action"], "added")
        self.assertEqual(first.data["like_count"], 1)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data["action"], "removed")
        self.assertEqual(second.data["like_count"], 0)

    @patch("users.authentication.verify_firebase_token")
    def test_comments_support_infinite_threads_editing_and_mentions(self, mock_verify):
        mock_verify.return_value = {
            "uid": self.user.firebase_uid,
            "email": self.user.email,
            "name": self.user.display_name,
        }

        root = self.client.post(
            f"/api/social/notes/{self.note.id}/comments/",
            {"content": "Top level for @helper_student"},
            format="json",
            **self.auth_headers(),
        )
        self.assertEqual(root.status_code, 201)
        root_id = root.data["id"]

        reply = self.client.post(
            f"/api/social/notes/{self.note.id}/comments/{root_id}/replies/",
            {"content": "Reply level 1"},
            format="json",
            **self.auth_headers(),
        )
        self.assertEqual(reply.status_code, 201)
        reply_id = reply.data["id"]

        nested_reply = self.client.post(
            f"/api/social/notes/{self.note.id}/comments/",
            {"content": "Reply level 2", "parent_id": reply_id},
            format="json",
            **self.auth_headers(),
        )
        self.assertEqual(nested_reply.status_code, 201)

        edited = self.client.patch(
            f"/api/social/comments/{reply_id}/",
            {"content": "Reply level 1 edited"},
            format="json",
            **self.auth_headers(),
        )
        self.assertEqual(edited.status_code, 200)
        self.assertTrue(edited.data["is_edited"])

        listing = self.client.get(
            f"/api/social/notes/{self.note.id}/comments/?sort=top",
            **self.auth_headers(),
        )
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.data), 1)
        self.assertEqual(listing.data[0]["descendant_count"], 2)
        self.assertEqual(listing.data[0]["mentioned_users"][0]["handle"], "helper_student")
        self.assertEqual(listing.data[0]["replies"][0]["replies"][0]["depth"], 2)

        deleted = self.client.delete(
            f"/api/social/comments/{reply_id}/",
            **self.auth_headers(),
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(Comment.objects.filter(id=reply_id).exists())

# Create your tests here.
