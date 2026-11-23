import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Compila toda la aplicación en un único index.html (funciona sin internet y con doble clic).
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  // Web Workers en formato clásico: el formato módulo no funciona al abrir el HTML con doble clic (file://)
  worker: { format: 'iife' },
  build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, cssCodeSplit: false, target: 'es2020' },
});
