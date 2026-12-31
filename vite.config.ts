import { defineConfig, type Plugin } from 'vite';

/** The desktop program loads nothing from the web, so one set of models is enough. It makes them small itself. */
const oneSet: Plugin = {
  name: 'one-set-of-models',
  enforce: 'pre',
  resolveId(id, from) { return process.env.TAURI_ENV_PLATFORM && id.startsWith('./small/') ? this.resolve(id.replace('small/', ''), from, { skipSelf: true }) : null; },
};

export default defineConfig({
  base: './', // works on GitHub Pages and inside Tauri
  define: { __VERSION__: JSON.stringify(process.env.KK_VERSION || 'dev'), __DOWNLOAD_SIZE__: JSON.stringify(process.env.KK_DOWNLOAD_SIZE || '') },
  plugins: [oneSet],
  clearScreen: false,
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 },
});
