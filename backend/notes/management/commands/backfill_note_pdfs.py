from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand

import uuid

from notes.image_pdf import build_pdf_from_image_urls
from notes.models import Note


class Command(BaseCommand):
    help = "Generate PDF files for notes created before PDF storage was added."

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Regenerate PDFs even for notes that already have a pdf_url.",
        )

    def handle(self, *args, **options):
        force = options["force"]
        queryset = Note.objects.all().order_by("id") if force else Note.objects.filter(pdf_url="").order_by("id")

        processed = 0
        skipped = 0

        for note in queryset:
            if not note.image_urls:
                skipped += 1
                self.stdout.write(f"Skipping note {note.id}: no images attached.")
                continue

            pdf_bytes = build_pdf_from_image_urls(note.image_urls)
            file_name = f"notes/{note.uploader.firebase_uid}/{uuid.uuid4().hex}.pdf"
            saved_path = default_storage.save(file_name, ContentFile(pdf_bytes))
            note.pdf_url = self._build_media_url(saved_path)
            note.save(update_fields=["pdf_url"])
            processed += 1
            self.stdout.write(f"Backfilled note {note.id} -> {note.pdf_url}")

        self.stdout.write(
            self.style.SUCCESS(
                f"PDF backfill complete. Processed: {processed}. Skipped: {skipped}."
            )
        )

    def _build_media_url(self, saved_path: str) -> str:
        media_base = settings.MEDIA_URL.rstrip("/")
        return f"http://127.0.0.1:8000{media_base}/{saved_path}"
