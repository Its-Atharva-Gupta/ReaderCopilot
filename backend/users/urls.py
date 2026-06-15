from django.urls import path

from . import views

urlpatterns = [
    path("register/", views.RegisterView.as_view()),
    path("me/", views.MeView.as_view()),
    path("profile/", views.ProfileView.as_view()),
    path("profile-picture/", views.ProfilePictureUploadView.as_view()),
    path("mentionable/", views.MentionableUsersView.as_view()),
]
