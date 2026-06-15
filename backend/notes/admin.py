from django.contrib import admin

from .models import Chapter, Note, Subject


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ("name", "class_level")
    list_filter = ("class_level",)
    search_fields = ("name",)


@admin.register(Chapter)
class ChapterAdmin(admin.ModelAdmin):
    list_display = ("title", "subject", "number")
    list_filter = ("subject__class_level", "subject")
    search_fields = ("title", "subject__name")


@admin.register(Note)
class NoteAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "uploader",
        "chapter",
        "is_teacher_verified",
        "like_count",
        "dislike_count",
        "created_at",
    )
    list_filter = ("is_teacher_verified", "chapter__subject__class_level")
    search_fields = ("title", "uploader__email", "uploader__display_name")

# Register your models here.
