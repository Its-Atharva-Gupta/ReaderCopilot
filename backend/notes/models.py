from django.db import models

from users.models import AppUser

CLASS_CHOICES = [(str(i), f"Class {i}") for i in range(1, 13)]


class Subject(models.Model):
    name = models.CharField(max_length=100)
    class_level = models.CharField(max_length=2, choices=CLASS_CHOICES)

    class Meta:
        unique_together = ("name", "class_level")

    def __str__(self):
        return f"Class {self.class_level} - {self.name}"


class Chapter(models.Model):
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="chapters")
    number = models.PositiveIntegerField()
    title = models.CharField(max_length=200)

    class Meta:
        unique_together = ("subject", "number")
        ordering = ["number"]

    def __str__(self):
        return f"Ch{self.number}: {self.title}"


class Note(models.Model):
    uploader = models.ForeignKey(AppUser, on_delete=models.CASCADE, related_name="notes")
    chapter = models.ForeignKey(Chapter, on_delete=models.CASCADE, related_name="notes")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    image_urls = models.JSONField(default=list)
    pdf_url = models.URLField(blank=True)
    is_teacher_verified = models.BooleanField(default=False)
    like_count = models.IntegerField(default=0)
    dislike_count = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title

    def net_score(self):
        return self.like_count - self.dislike_count

# Create your models here.
