import io
import urllib.request
from pathlib import Path
from typing import Iterable
from urllib.parse import unquote, urlparse

from django.conf import settings
from PIL import Image, ImageOps


def read_image_bytes(image_url: str) -> bytes:
    parsed = urlparse(image_url)
    media_url = settings.MEDIA_URL or "/media/"

    if parsed.path.startswith(media_url):
        relative_path = unquote(parsed.path[len(media_url):].lstrip("/"))
        local_path = Path(settings.MEDIA_ROOT) / relative_path
        if local_path.exists():
            return local_path.read_bytes()

    with urllib.request.urlopen(image_url, timeout=20) as response:
        return response.read()


def build_pdf_from_image_urls(image_urls: Iterable[str]) -> bytes:
    pages: list[Image.Image] = []

    for image_url in image_urls:
        image_bytes = read_image_bytes(image_url)

        with Image.open(io.BytesIO(image_bytes)) as source_image:
            page = ImageOps.exif_transpose(source_image).convert("RGB")
            pages.append(page.copy())

    if not pages:
        raise ValueError("At least one image is required to build a PDF.")

    output = io.BytesIO()
    first_page, remaining_pages = pages[0], pages[1:]
    first_page.save(output, format="PDF", save_all=True, append_images=remaining_pages)
    return output.getvalue()
