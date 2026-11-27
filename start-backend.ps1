# Запуск FastAPI-бэкенда (порт 8000).
# Использует пакеты из backend\libs, если они там установлены, иначе — из текущего окружения.
$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'

if (Test-Path (Join-Path $backend 'libs')) {
    $env:PYTHONPATH = (Join-Path $backend 'libs')
    Write-Host "Использую пакеты из backend\libs" -ForegroundColor Cyan
}

Set-Location $backend
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
