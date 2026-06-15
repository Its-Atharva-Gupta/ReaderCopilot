import re

from django.db import models


class AppUser(models.Model):
    firebase_uid = models.CharField(max_length=128, unique=True, db_index=True)
    email = models.EmailField(unique=True)
    display_name = models.CharField(max_length=100)
    username = models.CharField(max_length=32, unique=True, null=True, blank=True)
    profile_picture_url = models.URLField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    is_staff_member = models.BooleanField(default=False)
    invite_code_used = models.CharField(max_length=32, blank=True)

    def __str__(self):
        return self.email

    @property
    def mention_handle(self):
        local_part = self.email.split("@")[0] if self.email else self.display_name
        normalized = re.sub(r"[^a-z0-9_]+", "_", (local_part or "").strip().lower()).strip("_")
        return normalized or f"user_{self.id}"

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False


class InviteCode(models.Model):
    code = models.CharField(max_length=32, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    used_by = models.ForeignKey(
        AppUser,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="invite_used",
    )

    def __str__(self):
        return self.code

    @property
    def is_used(self):
        return self.used_by is not None

# Create your models here.
