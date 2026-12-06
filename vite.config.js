import { defineConfig } from 'vite'
import { sveltekit } from '@sveltejs/kit/vite'
import adapter from '@sveltejs/adapter-node'

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  server: {
    watch: {
      ignored: ['**/.direnv/**', '**/.cache/**', '**/.taste-skill/**', '**/dist/**', '**/build/**'],
      followSymlinks: false,
      usePolling: false,
    },
  },
  optimizeDeps: { entries: ['src/routes/+page.svelte'] },
})
