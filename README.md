# Загрузка изображений: FastAPI + Pillow + StaticFiles → React

Практическое задание 3.3 «Отдача файлов клиенту и отображение в React»
(дисциплина «Разработка на языке Python для React»).

Полный цикл: выбор файла в React с локальным предпросмотром → отправка на FastAPI через
`FormData` + Axios с прогрессом → валидация типа и размера → сохранение оригинала и создание
миниатюры через Pillow → раздача папки через `StaticFiles` → отображение миниатюры по полному
URL в React.

```
image-upload-app/
├── backend/                # FastAPI-сервер
│   ├── app/main.py         # вся логика: валидация, Pillow, StaticFiles, полные URL
│   ├── requirements.txt
│   └── uploads/            # создаётся автоматически
│       ├── originals/      # оригиналы
│       └── thumbnails/     # миниатюры (макс. сторона 320 px, пропорции сохранены)
├── frontend/               # React + Vite
│   ├── src/App.jsx         # выбор файла, предпросмотр, прогресс, результат, ошибки
│   ├── src/api.js          # Axios + FormData + onUploadProgress + разбор ошибок
│   └── scripts/e2e-check.mjs  # проверка полного цикла в браузере
├── testdata/               # тестовые файлы (валидные и «плохие»)
└── screenshots/            # снимки работающего интерфейса
```

## Запуск

Нужны два терминала: backend на `127.0.0.1:8000`, frontend на `127.0.0.1:5173`.

### Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Проверка: <http://127.0.0.1:8000/api/health> → `{"status":"ok"}`,
документация: <http://127.0.0.1:8000/docs>.

Если пакеты уже установлены в `backend/libs` (так они поставлены в этой рабочей папке),
запускать можно без venv:

```powershell
cd backend
$env:PYTHONPATH = "$PWD\libs"
python -m uvicorn app.main:app --reload --port 8000
```

### Frontend

```powershell
cd frontend
pnpm install
pnpm dev
```

Открыть <http://127.0.0.1:5173>. Адрес API при необходимости меняется через
`frontend/.env`: `VITE_API_BASE=http://127.0.0.1:8000`.

## API

`POST /api/upload` — `multipart/form-data`, поле `file`.

| Проверка | Правило | Ответ при нарушении |
|---|---|---|
| MIME-тип | только `image/png`, `image/jpeg` | `400` «Недопустимый тип файла…» |
| Размер | не больше 5 МБ (чтение порциями + `Content-Length`) | `400` «Файл больше 5.00 МБ…» |
| Содержимое | `PIL.Image.verify()` | `400` «Файл повреждён или не является изображением» |
| Пустой файл | — | `400` «Файл пустой…» |

Успешный ответ — полные URL, а не относительные пути:

```json
{
  "id": "20261125_201736_ce976327",
  "filename": "big.png",
  "content_type": "image/png",
  "size": 7470,
  "width": 1200,
  "height": 800,
  "thumbnail_width": 320,
  "thumbnail_height": 213,
  "original_url": "http://127.0.0.1:8000/uploads/originals/20261125_201736_ce976327.png",
  "thumbnail_url": "http://127.0.0.1:8000/uploads/thumbnails/20261125_201736_ce976327.png",
  "created_at": "2026-11-25T20:17:36+00:00"
}
```

`GET /uploads/...` — раздача файлов (`StaticFiles`, смонтирован на `/uploads`).

## Соответствие критериям

| Критерий | Где реализовано |
|---|---|
| 1. Backend: валидация и сохранение (2 б.) | `backend/app/main.py`: проверка `content_type`, лимит 5 МБ при чтении порциями, `verify()`, `HTTPException(400)` с понятным текстом |
| 2. Backend: Pillow и миниатюра (2 б.) | `backend/app/main.py`: `ImageOps.exif_transpose` + `thumbnail((320, 320), LANCZOS)`, сохранение в `uploads/thumbnails/` отдельно от `uploads/originals/` |
| 3. Backend: StaticFiles и URL (2 б.) | `app.mount("/uploads", StaticFiles(...))`; в ответе `original_url`/`thumbnail_url` собираются из `request.base_url` — с `http://` |
| 4. Frontend: выбор, предпросмотр, отправка (2 б.) | `frontend/src/App.jsx`: `input type="file"`, `URL.createObjectURL` (+ `revokeObjectURL`), drag&drop; `frontend/src/api.js`: `FormData` + Axios + `onUploadProgress` → полоса прогресса в процентах |
| 5. Frontend: результат и ошибки (2 б.) | `frontend/src/App.jsx`: карточка с миниатюрой и оригиналом по URL сервера; ошибка сервера показывается текстом в `.card--error`, приложение продолжает работать; клиентская проверка типа и размера до отправки |

## Проверка

Автотест полного цикла в реальном браузере (нужны запущенные backend и frontend,
Microsoft Edge):

```powershell
cd frontend
node scripts/e2e-check.mjs
```

Результат последнего прогона (8/8):

```
PASS  Страница React отрисована
PASS  Предпросмотр до отправки (blob:) — blob:http://127.0.0.1:5173/…, ширина 1200px
PASS  Прогресс загрузки отображается
PASS  thumbnail_url — полный URL сервера — http://127.0.0.1:8000/uploads/thumbnails/…png
PASS  Миниатюра загрузилась с сервера — 320×213
PASS  Ошибка сервера показана пользователю — «Файл повреждён или не является изображением.»
PASS  Приложение не упало после ошибки — ошибок в консоли нет
PASS  Клиентская проверка размера срабатывает — «Файл больше 5 МБ (6.00 МБ)…»
```

Скриншоты: `screenshots/01-preview.png`, `screenshots/02-success.png`, `screenshots/03-error.png`.

Проверка API вручную:

```powershell
curl.exe -s -X POST http://127.0.0.1:8000/api/upload -F "file=@testdata/big.png;type=image/png"
curl.exe -s -X POST http://127.0.0.1:8000/api/upload -F "file=@testdata/note.txt;type=text/plain"   # 400
curl.exe -s -X POST http://127.0.0.1:8000/api/upload -F "file=@testdata/huge.png;type=image/png"    # 400
```

Замечания по окружению: frontend использует `node-linker=hoisted` (`frontend/pnpm-workspace.yaml`) —
плоский `node_modules`, как у npm. Vite 7 выбран вместо Vite 8 (rolldown) из-за проблем с
разрешением пакетов в этом окружении.
