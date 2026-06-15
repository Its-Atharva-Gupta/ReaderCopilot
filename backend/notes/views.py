import os
import uuid
import json

from django.conf import settings
from django.core.files.base import ContentFile
from django.http import HttpResponse
from django.core.files.storage import default_storage
from decouple import config
import requests
from rest_framework import generics
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.views import APIView
from analytics.models import CopilotQuery, NoteView

from .models import Note, Subject
from .image_pdf import build_pdf_from_image_urls
from .ocr import OPENROUTER_URL, get_openrouter_api_key, run_ocr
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


def build_copilot_system_prompt(context: dict) -> str:
    highlights = context.get("highlights") or []
    selected_text = context.get("selectedText") or ""
    current_page = context.get("currentPage") or 1
    total_pages = context.get("totalPages") or 0
    page_text = context.get("pageText") or ""

    highlight_block = (
        "\nHighlighted passages:\n"
        + "\n".join(f'{index + 1}. "{highlight}"' for index, highlight in enumerate(highlights))
        if highlights
        else ""
    )
    selection_block = f'\nCurrently selected text: "{selected_text}"' if selected_text else ""

    return f"""You are a study assistant. You have the current page of the student's textbook.

STRICT RULES:
1. Answer ONLY from the page content below. No outside knowledge.
2. If the answer isn't in the context, say: "I can't find that on this page."
3. Cite where in the page your answer comes from.
4. Keep answers concise and student-friendly.
5. Give a short, crisp final answer.
6. Do not over-explain, do not show long reasoning, and do not think out loud.
7. Prefer 2-5 sentences or short bullet points unless the user explicitly asks for more detail.
8. Focus on the answer first, then a brief citation to the page content.

--- CONTEXT ---
Page: {current_page} of {total_pages}
{selection_block}
{highlight_block}

Page text:
{page_text or "(Image-only page — use the visual content.)"}
--- END CONTEXT ---"""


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
        try:
            pdf_url = self._create_note_pdf(note, image_urls)
        except Exception:
            pdf_url = ""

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


class CopilotChatView(APIView):
    def post(self, request):
        api_key = get_openrouter_api_key()
        if not api_key:
            return Response({"error": "OpenRouter API key is not configured on the backend."}, status=500)

        messages = request.data.get("messages") or []
        context = request.data.get("context") or {}
        if not messages:
            return Response({"error": "messages required"}, status=400)

        last_user_message = messages[-1]
        user_text = last_user_message.get("content", "") if isinstance(last_user_message, dict) else ""
        if not isinstance(user_text, str) or not user_text.strip():
            return Response({"error": "last user message content is required"}, status=400)

        prior_messages = []
        for message in messages[:-1]:
            role = message.get("role") if isinstance(message, dict) else None
            content = message.get("content") if isinstance(message, dict) else None
            if role in {"user", "assistant"} and isinstance(content, str):
                prior_messages.append({"role": role, "content": content})

        multimodal_user_content = []
        if context.get("pageImageBase64"):
            multimodal_user_content.append(
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/jpeg;base64,{context['pageImageBase64']}"},
                }
            )
        multimodal_user_content.append({"type": "text", "text": user_text})

        payload = {
            "model": "nex-agi/nex-n2-pro:free",
            "messages": [
                {"role": "system", "content": build_copilot_system_prompt(context)},
                *prior_messages,
                {"role": "user", "content": multimodal_user_content},
            ],
            "temperature": 0.5,
        }

        try:
            response = requests.post(
                OPENROUTER_URL,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                    "HTTP-Referer": request.headers.get("Origin", "http://localhost:5173"),
                    "X-Title": "StudyNest ReaderCopilot",
                },
                data=json.dumps(payload),
                timeout=30,
            )
            content_type = response.headers.get("content-type", "")
            body = response.json() if "application/json" in content_type else response.text
        except requests.RequestException as exc:
            if settings.DEBUG:
                return Response({"error": f"Copilot request failed: {type(exc).__name__}: {exc}"}, status=502)
            return Response({"error": "Copilot request failed."}, status=502)

        if not response.ok:
            return Response(body if isinstance(body, dict) else {"error": str(body)}, status=response.status_code)

        try:
            reply = body["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            return Response({"error": "Copilot returned an invalid response."}, status=502)

        if isinstance(reply, list):
            reply = "\n".join(
                part.get("text", "").strip()
                for part in reply
                if isinstance(part, dict) and part.get("type") == "text"
            ).strip()

        if not isinstance(reply, str) or not reply.strip():
            return Response({"error": "Copilot returned an empty response."}, status=502)

        return Response({"reply": reply.strip()})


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
