import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'THIRD-PARTY-LICENSES.md' },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/katex/')) return 'katex'
          if (id.includes('/node_modules/lucide-react/')) return 'lucide-react'
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
        },
      },
    },
  },
  plugins: [react()],
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/android/**', '**/release/**', '**/.android-jdk/**'] } },
  test: { include: ['tests/**/*.test.ts'] },
})
