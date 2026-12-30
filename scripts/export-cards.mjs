// Package the same Svelte components for offline viewing without a server.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

const result = await build({
  configFile: false,
  publicDir: false,
  plugins: [svelte({ configFile: false })],
  build: {
    write: false,
    lib: { entry: 'scripts/cards-entry.js', name: 'Cardfolio', formats: ['iife'] },
    minify: true,
  },
})
const output = result[0].output
const css = output.find(file => file.fileName.endsWith('.css')).source
const js = output.find(file => file.type === 'chunk').code.replaceAll('</script', '<\\/script')
const licenses = await Promise.all(['src/routes/cards/art/OFL.txt', 'static/lucide-license.txt']
  .map(path => readFile(path, 'utf8')))
await mkdir('dist', { recursive: true })
await writeFile('dist/Cardfolio.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<!-- ${licenses.join('\n')} -->
<title>Cardfolio</title><style>${css}</style></head>
<body><script>${js}</script></body></html>`)
