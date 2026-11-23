import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.mjs' : 'index.cjs'),
    },
    rollupOptions: {
      external: [
        'vue',
        '@einfach/core',
        '@einfach/vue',
        '@grid-table-vue/core',
        '@grid-tree-vue/core',
      ],
      output: {
        exports: 'named',
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
})
