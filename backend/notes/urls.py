from django.urls import path

from . import views

urlpatterns = [
    path("taxonomy/", views.TaxonomyView.as_view()),
    path("upload/", views.NoteImageUploadView.as_view()),
    path("copilot-query/", views.RecordCopilotQueryView.as_view()),
    path("copilot-chat/", views.CopilotChatView.as_view()),
    path("", views.NoteListCreateView.as_view()),
    path("<int:pk>/", views.NoteDetailView.as_view()),
    path("<int:pk>/ocr/", views.NoteOCRView.as_view()),
    path("<int:pk>/pdf/", views.NotePDFExportView.as_view()),
]
