import base64
import json
import urllib.request
from pathlib import Path

import requests
from decouple import Config, RepositoryEnv, config

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OCR_MODEL = "nex-agi/nex-n2-pro:free"
ROOT_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
FRONTEND_ENV_PATH = Path(__file__).resolve().parents[2] / "frontend" / ".env"


def get_openrouter_api_key() -> str:
    key = config("OPENROUTER_API_KEY", default="")
    if key:
        return key

    backend_vite_key = config("VITE_OPENROUTER_API_KEY", default="")
    if backend_vite_key:
        return backend_vite_key

    if FRONTEND_ENV_PATH.exists():
        frontend_config = Config(RepositoryEnv(FRONTEND_ENV_PATH))
        frontend_key = frontend_config("VITE_OPENROUTER_API_KEY", default="")
        if frontend_key:
            return frontend_key

    if ROOT_ENV_PATH.exists():
        root_config = Config(RepositoryEnv(ROOT_ENV_PATH))
        return root_config("VITE_OPENROUTER_API_KEY", default="")

    return ""


def build_ocr_prompt() -> str:
    return (
        "You are an OCR transcription assistant for student notes. "
        "Read the provided image carefully and extract the visible text as faithfully as possible.\n\n"
        "Rules:\n"
        "1. Return only the transcription.\n"
        "2. Preserve line breaks, headings, numbering, and bullet structure when visible.\n"
        "3. Do not explain, summarize, or correct the content.\n"
        "4. If part of the text is unclear, make your best effort and mark uncertain text with [unclear].\n"
        "5. Ignore decorative backgrounds and focus on the note content."
    )


def run_ocr(image_url: str) -> str:
    api_key = get_openrouter_api_key()
    if not api_key:
        raise ValueError("Missing OpenRouter API key for OCR.")

    response = urllib.request.urlopen(image_url, timeout=10)
    image_bytes = response.read()
    image_b64 = base64.b64encode(image_bytes).decode("utf-8")

    payload = {
        "model": OCR_MODEL,
        "messages": [
            {"role": "system", "content": build_ocr_prompt()},
            {
                "role": "user",
                "content": [
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"},
                    },
                    {
                        "type": "text",
                        "text": "Transcribe all visible note text from this image.",
                    },
                ],
            },
        ],
        "temperature": 0,
        "max_tokens": 2000,
    }

    result = requests.post(
        OPENROUTER_URL,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "StudyNest OCR",
        },
        data=json.dumps(payload),
        timeout=25,
    )
    if result.status_code == 429:
        raise ValueError("OpenRouter rate limit exceeded. Wait and try OCR again later.")
    result.raise_for_status()
    data = result.json()

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        return ""

    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        text_parts = [
            part.get("text", "").strip()
            for part in content
            if isinstance(part, dict) and part.get("type") == "text"
        ]
        return "\n".join(part for part in text_parts if part).strip()

    return ""
