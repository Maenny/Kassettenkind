import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works on GitHub Pages and inside Tauri
  define: { __VERSION__: JSON.stringify(process.env.KK_VERSION || 'dev') },
  clearScreen: false,
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 },
});
