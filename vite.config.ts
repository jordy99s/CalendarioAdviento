import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [], // T5: contentPlugin, T11: editorPlugin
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
