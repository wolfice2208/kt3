import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Фронтенд запускается на 5173, backend — на 8000 (см. README).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      // Служебные временные каталоги редакторов/инструментов не нужно отслеживать.
      ignored: ['**/.*.tmpdir/**', '**/.*.tmp', '**/dist/**'],
    },
  },
})
