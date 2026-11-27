import { useCallback, useEffect, useRef, useState } from 'react'
import { ALLOWED_TYPES, MAX_FILE_SIZE, uploadImage, extractErrorMessage } from './api.js'

const ACCEPT_ATTR = ALLOWED_TYPES.join(',')

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`
}

export default function App() {
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('idle') // idle | uploading | success | error
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [isDragging, setIsDragging] = useState(false)

  const inputRef = useRef(null)
  const previewUrlRef = useRef(null)

  // Освобождаем объектный URL, чтобы не текла память.
  const resetPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setPreviewUrl(null)
  }, [])

  useEffect(() => resetPreview, [resetPreview])

  /** Проверка файла на клиенте: тип и размер (сервер проверяет то же самое). */
  const validateFile = (candidate) => {
    if (!ALLOWED_TYPES.includes(candidate.type)) {
      return 'Поддерживаются только изображения PNG и JPEG.'
    }
    if (candidate.size > MAX_FILE_SIZE) {
      return `Файл больше 5 МБ (${formatSize(candidate.size)}). Выберите изображение меньшего размера.`
    }
    if (candidate.size === 0) {
      return 'Файл пустой. Выберите другое изображение.'
    }
    return null
  }

  const selectFile = (candidate) => {
    if (!candidate) return

    // Сбрасываем результат предыдущей загрузки.
    setResult(null)
    setProgress(0)
    setStatus('idle')

    const validationError = validateFile(candidate)
    if (validationError) {
      resetPreview()
      setFile(null)
      setError(validationError)
      if (inputRef.current) inputRef.current.value = ''
      return
    }

    setError(null)
    setFile(candidate)

    // Локальный предпросмотр до отправки на сервер.
    resetPreview()
    const objectUrl = URL.createObjectURL(candidate)
    previewUrlRef.current = objectUrl
    setPreviewUrl(objectUrl)
  }

  const handleInputChange = (event) => {
    selectFile(event.target.files?.[0] ?? null)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    selectFile(event.dataTransfer.files?.[0] ?? null)
  }

  const handleUpload = async () => {
    if (!file || status === 'uploading') return

    setStatus('uploading')
    setProgress(0)
    setError(null)
    setResult(null)

    try {
      const data = await uploadImage(file, setProgress)
      setProgress(100)
      setResult(data)
      setStatus('success')
    } catch (uploadError) {
      // Ошибка сервера (400 и др.) — показываем текст, приложение не падает.
      setError(extractErrorMessage(uploadError))
      setStatus('error')
    }
  }

  const handleReset = () => {
    resetPreview()
    setFile(null)
    setResult(null)
    setError(null)
    setProgress(0)
    setStatus('idle')
    if (inputRef.current) inputRef.current.value = ''
  }

  const isUploading = status === 'uploading'

  return (
    <div className="page">
      <header className="page__header">
        <h1>Загрузка изображения</h1>
        <p className="page__subtitle">
          FastAPI + Pillow + StaticFiles на сервере, React + Axios + FormData в браузере
        </p>
      </header>

      <section className="card">
        <h2 className="card__title">1. Выберите файл</h2>

        <label
          className={`dropzone${isDragging ? ' dropzone--active' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_ATTR}
            onChange={handleInputChange}
            className="dropzone__input"
          />
          <span className="dropzone__icon">🖼️</span>
          <span className="dropzone__text">
            Нажмите, чтобы выбрать изображение, или перетащите файл сюда
          </span>
          <span className="dropzone__hint">PNG или JPEG, не больше 5 МБ</span>
        </label>

        {file && (
          <p className="file-info">
            <strong>{file.name}</strong> · {formatSize(file.size)} · {file.type}
          </p>
        )}

        {previewUrl && (
          <figure className="preview">
            <img src={previewUrl} alt="Локальный предпросмотр выбранного файла" />
            <figcaption>Локальный предпросмотр (URL.createObjectURL)</figcaption>
          </figure>
        )}

        <div className="actions">
          <button
            type="button"
            className="button button--primary"
            onClick={handleUpload}
            disabled={!file || isUploading}
          >
            {isUploading ? 'Отправка…' : 'Загрузить на сервер'}
          </button>
          <button
            type="button"
            className="button"
            onClick={handleReset}
            disabled={isUploading || (!file && !result && !error)}
          >
            Сбросить
          </button>
        </div>

        {(isUploading || status === 'success') && (
          <div className="progress" aria-live="polite">
            <div className="progress__bar" style={{ width: `${progress}%` }} />
            <span className="progress__label">{progress}%</span>
          </div>
        )}
      </section>

      {error && (
        <section className="card card--error" role="alert">
          <h2 className="card__title">Ошибка загрузки</h2>
          <p>{error}</p>
          <p className="card__note">Исправьте файл и попробуйте снова — приложение продолжает работать.</p>
        </section>
      )}

      {result && (
        <section className="card card--success">
          <h2 className="card__title">2. Результат с сервера</h2>
          <div className="result">
            <figure className="result__figure">
              {/* Миниатюра приходит с сервера по полному URL */}
              <img src={result.thumbnail_url} alt="Миниатюра, созданная сервером" />
              <figcaption>
                thumbnail: {result.thumbnail_width}×{result.thumbnail_height}
              </figcaption>
            </figure>
            <figure className="result__figure">
              <img src={result.original_url} alt="Оригинал, сохранённый на сервере" />
              <figcaption>
                оригинал: {result.width}×{result.height}
              </figcaption>
            </figure>
          </div>

          <dl className="details">
            <dt>Файл</dt>
            <dd>{result.filename}</dd>
            <dt>Размер</dt>
            <dd>{formatSize(result.size)}</dd>
            <dt>thumbnail_url</dt>
            <dd>
              <a href={result.thumbnail_url} target="_blank" rel="noreferrer">
                {result.thumbnail_url}
              </a>
            </dd>
            <dt>original_url</dt>
            <dd>
              <a href={result.original_url} target="_blank" rel="noreferrer">
                {result.original_url}
              </a>
            </dd>
          </dl>
        </section>
      )}
    </div>
  )
}
