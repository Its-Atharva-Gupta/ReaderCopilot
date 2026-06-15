from django.contrib import admin

from .models import Comment, Vote


@admin.register(Vote)
class VoteAdmin(admin.ModelAdmin):
    list_display = ("user", "note", "value")
    list_filter = ("value",)
    search_fields = ("user__email", "note__title")


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("user", "note", "parent", "created_at", "edited_at")
    search_fields = ("user__email", "note__title", "content")

# Register your models here.
