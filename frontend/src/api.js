import axios from 'axios'

// Адрес backend-сервера можно переопределить через frontend/.env (VITE_API_BASE).
export const API_BASE = (import.meta.env.VITE_API_BASE ?? 'http://127.0.0.1:8000').replace(/\/+$/, '')

export const MAX_FILE_SIZE = 5 * 1024 * 1024
export const ALLOWED_TYPES = ['image/png', 'image/jpeg']

const api = axios.create({
  baseURL: API_BASE,
  timeout: 60_000,
})

/**
 * Достаёт человекочитаемый текст ошибки из ответа FastAPI/Axios
 * (detail может быть строкой либо массивом ошибок валидации).
 */
export function extractErrorMessage(error) {
  if (error?.response) {
    const detail = error.response.data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((item) => item?.msg ?? String(item)).join('; ')
    }
    if (error.response.status === 413) return 'Файл слишком большой для сервера.'
    return `Сервер вернул ошибку ${error.response.status}.`
  }
  if (error?.code === 'ECONNABORTED') return 'Превышено время ожидания ответа сервера.'
  return 'Не удалось связаться с сервером. Проверьте, что backend запущен на ' + API_BASE + '.'
}

/**
 * Отправка файла на backend через FormData с отображением прогресса.
 * onUploadProgress даёт процент отправленных байт.
 */
export async function uploadImage(file, onProgress) {
  const formData = new FormData()
  formData.append('file', file)

  const { data } = await api.post('/api/upload', formData, {
    onUploadProgress: (event) => {
      if (!event.total) return
      const percent = Math.round((event.loaded * 100) / event.total)
      onProgress?.(percent)
    },
  })

  return data
}
