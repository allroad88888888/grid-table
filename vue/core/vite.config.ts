import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [vue()],
  resolve:
    command !== 'build'
      ? {
          alias: {
            '@grid-table-vue/core/style.css': resolve(__dirname, './dist/style.css'),
            '@grid-table-vue/core': resolve(__dirname, './src/index.ts'),
            '@grid-table-vue/basic': resolve(__dirname, '../basic/src/index.ts'),
            '@grid-table-vue/paste': resolve(__dirname, '../paste/src/index.ts'),
            '@grid-table-vue/view': resolve(__dirname, '../table/src/index.ts'),
            '@grid-tree-vue/core/style.css': resolve(__dirname, '../tree/src/tree.css'),
            '@grid-tree-vue/core': resolve(__dirname, '../tree/src/index.ts'),
            '@grid-tree-vue/select': resolve(__dirname, '../tree-select/src/index.ts'),
          },
        }
      : undefined,
  server: {
    port: 5175,
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.mjs' : 'index.cjs'),
    },
    rollupOptions: {
      external: ['vue', '@einfach/core', '@einfach/vue'],
    },
  },
  test: {
    environment: 'jsdom',
  },
}))
