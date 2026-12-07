import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep Vite from watching your data folder, so saving notes never triggers a page reload.
  server: { watch: { ignored: ['**/data/**'] } },
  // pdf.js is big; that's fine for an app that only runs on your own computer.
  build: { chunkSizeWarningLimit: 2500 },
});
