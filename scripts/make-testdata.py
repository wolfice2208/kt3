"""Генерация тестовых файлов: валидные картинки и «плохие» файлы для проверки ошибок."""

import random
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "testdata"
OUT.mkdir(exist_ok=True)

# 1. Валидный PNG 1200x800
png = Image.new("RGB", (1200, 800))
draw = ImageDraw.Draw(png)
for y in range(800):
    draw.line([(0, y), (1200, y)], fill=(y * 255 // 800, 120, 255 - y * 255 // 800))
draw.ellipse([400, 200, 800, 600], fill=(255, 255, 255))
png.save(OUT / "big.png")

# 2. Валидный JPEG-портрет 800x1200
jpeg = Image.new("RGB", (800, 1200), (30, 100, 220))
ImageDraw.Draw(jpeg).rectangle([100, 100, 700, 1100], fill=(250, 220, 40))
jpeg.save(OUT / "portrait.jpg", quality=90)

# 3. Не картинка, но с расширением .png
(OUT / "fake.png").write_bytes(b"this is definitely not a png" * 100)

# 4. Файл больше 5 МБ
(OUT / "huge.png").write_bytes(b"\x89PNG\r\n\x1a\n" + random.randbytes(6 * 1024 * 1024))

# 5. Обычный текстовый файл
(OUT / "note.txt").write_text("hello", encoding="utf-8")

print(f"Тестовые файлы созданы в {OUT}")
