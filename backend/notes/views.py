import os
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from django.http import HttpResponse
from django.core.files.storage import default_storage
from decouple import config
from rest_framework import generics
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.views import APIView
from analytics.models import CopilotQuery, NoteView

from .models import Note, Subject
from .image_pdf import build_pdf_from_image_urls
from .ocr import run_ocr
from .pdf_export import generate_pdf
from .red_pen import has_red_pen
from .serializers import NoteCreateSerializer, NoteSerializer, SubjectSerializer


def red_pen_check_enabled() -> bool:
    default = "False" if settings.DEBUG else "True"
    return str(config("ENABLE_RED_PEN_CHECK", default=default)).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


class TaxonomyView(APIView):
    def get(self, request):
        class_level = request.query_params.get("class_level")
        queryset = Subject.objects.prefetch_related("chapters")
        if class_level:
            queryset = queryset.filter(class_level=class_level)
        return Response(SubjectSerializer(queryset, many=True).data)


class NoteImageUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response({"error": "file required"}, status=400)

        ext = os.path.splitext(upload.name)[1].lower() or ".bin"
        file_name = f"notes/{request.user.firebase_uid}/{uuid.uuid4().hex}{ext}"
        saved_path = default_storage.save(file_name, upload)
        file_url = request.build_absolute_uri(settings.MEDIA_URL + saved_path)
        return Response({"url": file_url}, status=201)


class NoteListCreateView(generics.ListCreateAPIView):
    def get_serializer_class(self):
        return NoteCreateSerializer if self.request.method == "POST" else NoteSerializer

    def get_queryset(self):
        queryset = Note.objects.select_related("uploader", "chapter__subject").all()
        chapter_id = self.request.query_params.get("chapter_id")
        subject_id = self.request.query_params.get("subject_id")
        class_level = self.request.query_params.get("class_level")
        if chapter_id:
            queryset = queryset.filter(chapter_id=chapter_id)
        if subject_id:
            queryset = queryset.filter(chapter__subject_id=subject_id)
        if class_level:
            queryset = queryset.filter(chapter__subject__class_level=class_level)
        return queryset

    def perform_create(self, serializer):
        image_urls = serializer.validated_data.get("image_urls", [])
        is_verified = False
        if image_urls and red_pen_check_enabled():
            is_verified = any(has_red_pen(url) for url in image_urls[:3])
        note = serializer.save(
            uploader=self.request.user,
            is_teacher_verified=is_verified,
        )
        pdf_url = self._create_note_pdf(note, image_urls)
        if pdf_url:
            note.pdf_url = pdf_url
            note.save(update_fields=["pdf_url"])
        self.note = note

    def _create_note_pdf(self, note: Note, image_urls: list[str]) -> str:
        if not image_urls:
            return ""

        pdf_bytes = build_pdf_from_image_urls(image_urls)
        file_name = f"notes/{note.uploader.firebase_uid}/{uuid.uuid4().hex}.pdf"
        saved_path = default_storage.save(file_name, ContentFile(pdf_bytes))
        return self.request.build_absolute_uri(settings.MEDIA_URL + saved_path)

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        note = getattr(self, "note", None)
        if note is not None:
            response.data = NoteSerializer(note).data
        return response


class NoteDetailView(generics.RetrieveDestroyAPIView):
    queryset = Note.objects.select_related("uploader", "chapter__subject")
    serializer_class = NoteSerializer

    def retrieve(self, request, *args, **kwargs):
        response = super().retrieve(request, *args, **kwargs)
        NoteView.objects.create(user=request.user, note_id=kwargs["pk"])
        return response

    def destroy(self, request, *args, **kwargs):
        note = self.get_object()
        if note.uploader_id != request.user.id:
            return Response({"error": "You can only delete your own notes."}, status=403)

        deleted_id = note.id
        note.delete()
        return Response({"status": "deleted", "id": deleted_id})


class RecordCopilotQueryView(APIView):
    def post(self, request):
        CopilotQuery.objects.create(
            user=request.user,
            subject_id=request.data.get("subject_id"),
            chapter_id=request.data.get("chapter_id"),
        )
        return Response({"status": "ok"})


class NoteOCRView(APIView):
    def post(self, request, pk):
        image_url = request.data.get("image_url")
        if not image_url:
            return Response({"error": "image_url required"}, status=400)
        try:
            return Response({"text": run_ocr(image_url)})
        except Exception as exc:
            if settings.DEBUG:
                return Response({"error": f"OCR failed: {type(exc).__name__}: {exc}"}, status=502)
            return Response({"error": "OCR failed."}, status=502)


class NotePDFExportView(APIView):
    def post(self, request, pk):
        try:
            note = Note.objects.get(pk=pk)
        except Note.DoesNotExist:
            return Response(status=404)

        text = request.data.get("text", "")
        pdf_bytes = generate_pdf(note.title, text)
        return HttpResponse(
            pdf_bytes,
            content_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{note.title}.pdf"'},
        )
