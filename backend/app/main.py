"""FastAPI-бэкенд практического задания 3.3.

Что делает сервер:
1. Принимает изображение через UploadFile и валидирует тип (image/png, image/jpeg)
   и размер (не более 5 МБ). При нарушении возвращает 400 с понятным текстом.
2. Через Pillow создаёт миниатюру с сохранением пропорций в отдельной папке.
3. Раздаёт папку uploads через StaticFiles, а в ответе отдаёт полные URL (http://...).
"""

from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError

# --- Пути -------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
ORIGINALS_DIR = UPLOAD_DIR / "originals"
THUMBNAILS_DIR = UPLOAD_DIR / "thumbnails"
for _directory in (ORIGINALS_DIR, THUMBNAILS_DIR):
    _directory.mkdir(parents=True, exist_ok=True)

# --- Ограничения ------------------------------------------------------------
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 МБ
ALLOWED_CONTENT_TYPES = {"image/png": ".png", "image/jpeg": ".jpg"}
THUMBNAIL_SIZE = (320, 320)  # максимальная сторона миниатюры, пропорции сохраняются
CHUNK_SIZE = 64 * 1024
JPEG_QUALITY = 85

app = FastAPI(title="Image Upload API", version="1.0.0")

# Фронтенд Vite работает на другом порту, поэтому нужен CORS.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Раздача сохранённых файлов: /uploads/originals/..., /uploads/thumbnails/...
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


def _human_size(size: int) -> str:
    return f"{size / (1024 * 1024):.2f} МБ"


async def _read_limited(upload: UploadFile) -> bytes:
    """Читает файл порциями и обрывает чтение, как только превышен лимит."""
    data = bytearray()
    while True:
        chunk = await upload.read(CHUNK_SIZE)
        if not chunk:
            break
        data.extend(chunk)
        if len(data) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Файл больше {_human_size(MAX_FILE_SIZE)}. "
                    "Загрузите изображение размером до 5 МБ."
                ),
            )
    return bytes(data)


def _base_url(request: Request) -> str:
    """Полный базовый URL, чтобы отдавать клиенту абсолютные ссылки."""
    return str(request.base_url).rstrip("/")


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/upload")
async def upload_image(request: Request, file: UploadFile = File(...)) -> dict:
    """Загрузка изображения: валидация -> сохранение оригинала -> миниатюра -> полные URL."""

    # 1. Проверка MIME-типа
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Недопустимый тип файла: «{file.content_type or 'не указан'}». "
                "Разрешены только image/png и image/jpeg."
            ),
        )

    # 2. Быстрая проверка размера по заголовку Content-Length (если он есть)
    declared_size = request.headers.get("content-length")
    if declared_size and declared_size.isdigit() and int(declared_size) > MAX_FILE_SIZE * 1.01:
        raise HTTPException(
            status_code=400,
            detail=f"Файл больше {_human_size(MAX_FILE_SIZE)}. Максимальный размер — 5 МБ.",
        )

    # 3. Чтение с контролем размера
    raw = await _read_limited(file)
    if not raw:
        raise HTTPException(status_code=400, detail="Файл пустой. Выберите изображение.")

    # 4. Проверка, что содержимое действительно картинка (а не только MIME-заголовок)
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Файл повреждён или не является изображением.",
        ) from None

    try:
        image = Image.open(io.BytesIO(raw))
        image = ImageOps.exif_transpose(image)  # учитываем поворот из EXIF
        image.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать изображение. Загрузите другой файл.",
        ) from None

    # 5. Сохраняем оригинал
    extension = ALLOWED_CONTENT_TYPES[content_type]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    file_id = f"{stamp}_{uuid.uuid4().hex[:8]}"

    original_path = ORIGINALS_DIR / f"{file_id}{extension}"
    original_path.write_bytes(raw)

    # 6. Миниатюра с сохранением пропорций — в отдельной папке
    thumbnail = image.copy()
    thumbnail.thumbnail(THUMBNAIL_SIZE, Image.LANCZOS)
    if extension == ".jpg" and thumbnail.mode not in ("RGB", "L"):
        thumbnail = thumbnail.convert("RGB")

    thumbnail_path = THUMBNAILS_DIR / f"{file_id}{extension}"
    save_kwargs: dict = {}
    if extension == ".jpg":
        save_kwargs = {"quality": JPEG_QUALITY, "optimize": True}
    else:
        save_kwargs = {"optimize": True}
    thumbnail.save(thumbnail_path, **save_kwargs)

    base = _base_url(request)
    relative_original = f"/uploads/originals/{original_path.name}"
    relative_thumbnail = f"/uploads/thumbnails/{thumbnail_path.name}"

    # 7. Полные URL, а не относительные пути
    return {
        "id": file_id,
        "filename": file.filename,
        "content_type": content_type,
        "size": len(raw),
        "width": image.width,
        "height": image.height,
        "thumbnail_width": thumbnail.width,
        "thumbnail_height": thumbnail.height,
        "original_url": f"{base}{relative_original}",
        "thumbnail_url": f"{base}{relative_thumbnail}",
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
