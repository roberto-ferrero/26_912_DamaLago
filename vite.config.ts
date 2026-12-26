import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { lanHttps } from './tools/lan-https.ts'

// `vite build --mode single` produces one self-contained HTML file.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [lanHttps()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2500, assetsInlineLimit: mode === 'single' ? 1e8 : 4096 }
}))
