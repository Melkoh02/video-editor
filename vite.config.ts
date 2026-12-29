import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js with the list of built files, so the app opens without a connection. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((file) => file !== 'index.html'), ...readdirSync('public')].sort()
      const worker = readFileSync('src/service-worker.js', 'utf8')
      const hash = createHash('sha256').update(worker).update(files.join())
      for (const file of readdirSync('public')) hash.update(readFileSync(`public/${file}`))
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker
          .replace('__FILES__', () => JSON.stringify(files))
          .replace('__VERSION__', () => JSON.stringify(hash.digest('hex').slice(0, 12))),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offline()],
  base: './',
})
