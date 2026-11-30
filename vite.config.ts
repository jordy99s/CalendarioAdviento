import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { contentPlugin } from './tools/vite-content-plugin';

export default defineConfig({
  base: './',
  plugins: [contentPlugin()], // T11: editorPlugin
  build: {
    assetsDir: '_app',
    outDir: process.env.OUT_DIR ?? 'dist',
    rollupOptions: {
      // Explicit single entry: editor.html is never part of the build.
      input: fileURLToPath(new URL('./index.html', import.meta.url)),
    },
  },
  server: {
    host: 'localhost',
  },
});
