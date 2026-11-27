# Запуск React-фронтенда (Vite, порт 5173).
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot 'frontend')

if (-not (Test-Path 'node_modules')) {
    pnpm install
}

pnpm dev
