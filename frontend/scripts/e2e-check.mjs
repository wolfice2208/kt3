/**
 * Проверка полного цикла в реальном браузере (Edge) через playwright-core.
 * Запуск: node scripts/e2e-check.mjs
 * Требует запущенных backend (8000) и frontend (5173).
 */
import { chromium } from 'playwright-core'

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const APP_URL = 'http://127.0.0.1:5173'
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const TESTDATA = `${ROOT}../testdata`
const OUT = `${ROOT}../screenshots`

const browser = await chromium.launch({ executablePath: EDGE, headless: true })
const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } })

const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(String(error)))
page.on('console', (message) => {
  // Сетевые 4xx сами по себе ожидаемы (сервер отвечает 400 на плохой файл).
  const text = message.text()
  const isNetworkNoise = text.includes('Failed to load resource')
  if (message.type() === 'error' && !isNetworkNoise) pageErrors.push(`console.error: ${text}`)
})

const results = []
const check = (name, passed, detail = '') => {
  results.push({ name, passed, detail })
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

await page.goto(APP_URL, { waitUntil: 'networkidle' })
check('Страница React отрисована', await page.getByRole('heading', { name: 'Загрузка изображения' }).isVisible())

// --- 1. Выбор файла и локальный предпросмотр ---
await page.setInputFiles('input[type=file]', `${TESTDATA}\\big.png`)
const preview = page.locator('.preview img')
await preview.waitFor()
const previewSrc = await preview.getAttribute('src')
const previewWidth = await preview.evaluate((img) => img.naturalWidth)
check('Предпросмотр до отправки (blob:)', previewSrc.startsWith('blob:'), `${previewSrc.slice(0, 24)}…, ширина ${previewWidth}px`)

await page.screenshot({ path: `${OUT}/01-preview.png`, fullPage: true })

// --- 2. Отправка и прогресс ---
const progressText = page.locator('.progress__label')
await page.getByRole('button', { name: 'Загрузить на сервер' }).click()
const sawProgress = await progressText
  .waitFor({ timeout: 5000 })
  .then(() => true)
  .catch(() => false)
const percent = sawProgress ? await progressText.innerText() : '(не поймали)'
check('Прогресс загрузки отображается', sawProgress, `показано «${percent}»`)

// --- 3. Результат: миниатюра с сервера ---
const resultCard = page.locator('.card--success')
await resultCard.waitFor({ timeout: 15000 })
const thumb = resultCard.locator('img').first()
const thumbUrl = await thumb.getAttribute('src')
const thumbWidth = await thumb.evaluate((img) => img.naturalWidth)
const thumbHeight = await thumb.evaluate((img) => img.naturalHeight)
check('thumbnail_url — полный URL сервера', thumbUrl.startsWith('http://127.0.0.1:8000/uploads/thumbnails/'), thumbUrl)
check('Миниатюра загрузилась с сервера', thumbWidth > 0, `${thumbWidth}×${thumbHeight}`)

await page.screenshot({ path: `${OUT}/02-success.png`, fullPage: true })

// --- 4. Ошибка сервера (файл с типом image/png, но не картинка) ---
await page.getByRole('button', { name: 'Сбросить' }).click()
await page.setInputFiles('input[type=file]', `${TESTDATA}\\fake.png`)
await page.getByRole('button', { name: 'Загрузить на сервер' }).click()
const errorCard = page.locator('.card--error')
await errorCard.waitFor({ timeout: 15000 })
const errorText = (await errorCard.innerText()).replace(/\s+/g, ' ')
check('Ошибка сервера показана пользователю', errorText.includes('повреждён') || errorText.includes('400'), errorText.slice(0, 120))
check('Приложение не упало после ошибки', pageErrors.length === 0, pageErrors.join(' | ') || 'ошибок в консоли нет')

await page.screenshot({ path: `${OUT}/03-error.png`, fullPage: true })

// --- 5. Ошибка валидации на клиенте (большой файл) ---
await page.getByRole('button', { name: 'Сбросить' }).click()
await page.setInputFiles('input[type=file]', `${TESTDATA}\\huge.png`)
await errorCard.waitFor({ timeout: 5000 })
const clientErrorText = (await errorCard.innerText()).replace(/\s+/g, ' ')
check('Клиентская проверка размера срабатывает', clientErrorText.includes('5 МБ'), clientErrorText.slice(0, 120))

await browser.close()

const failed = results.filter((item) => !item.passed)
console.log(`\nИтого: ${results.length - failed.length}/${results.length} проверок пройдено`)
process.exit(failed.length === 0 ? 0 : 1)
