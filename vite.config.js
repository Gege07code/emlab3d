import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Compila toda la aplicación en un único index.html (funciona sin internet y con doble clic).
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, cssCodeSplit: false, target: 'es2020' },
});
