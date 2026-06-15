from django.db import models

from notes.models import Chapter, Note, Subject
from users.models import AppUser


class NoteView(models.Model):
    user = models.ForeignKey(AppUser, on_delete=models.CASCADE, related_name="note_views")
    note = models.ForeignKey(Note, on_delete=models.CASCADE, related_name="views")
    viewed_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=["viewed_at"]),
            models.Index(fields=["note", "viewed_at"]),
        ]


class CopilotQuery(models.Model):
    user = models.ForeignKey(AppUser, on_delete=models.CASCADE, related_name="copilot_queries")
    subject = models.ForeignKey(
        Subject,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="copilot_queries",
    )
    chapter = models.ForeignKey(
        Chapter,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="copilot_queries",
    )
    queried_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=["queried_at"]),
        ]

# Create your models here.
