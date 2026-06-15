from django.contrib import admin

from .models import AppUser, InviteCode


@admin.register(AppUser)
class AppUserAdmin(admin.ModelAdmin):
    list_display = (
        "email",
        "display_name",
        "firebase_uid",
        "is_staff_member",
        "invite_code_used",
        "created_at",
    )
    search_fields = ("email", "display_name", "firebase_uid")
    list_filter = ("is_staff_member",)


@admin.register(InviteCode)
class InviteCodeAdmin(admin.ModelAdmin):
    list_display = ("code", "used_by", "created_at", "is_used")
    search_fields = ("code",)

# Register your models here.
