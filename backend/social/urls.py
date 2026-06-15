from django.urls import path

from . import views

urlpatterns = [
    path("notes/<int:pk>/vote/", views.VoteView.as_view()),
    path("notes/<int:pk>/comments/", views.CommentListCreateView.as_view()),
    path(
        "notes/<int:note_pk>/comments/<int:comment_pk>/replies/",
        views.ReplyCreateView.as_view(),
    ),
    path("comments/<int:comment_id>/", views.CommentDetailView.as_view()),
]
