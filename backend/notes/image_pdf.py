import io
import urllib.request
from typing import Iterable

from PIL import Image, ImageOps


def build_pdf_from_image_urls(image_urls: Iterable[str]) -> bytes:
    pages: list[Image.Image] = []

    for image_url in image_urls:
        with urllib.request.urlopen(image_url, timeout=20) as response:
            image_bytes = response.read()

        with Image.open(io.BytesIO(image_bytes)) as source_image:
            page = ImageOps.exif_transpose(source_image).convert("RGB")
            pages.append(page.copy())

    if not pages:
        raise ValueError("At least one image is required to build a PDF.")

    output = io.BytesIO()
    first_page, remaining_pages = pages[0], pages[1:]
    first_page.save(output, format="PDF", save_all=True, append_images=remaining_pages)
    return output.getvalue()
