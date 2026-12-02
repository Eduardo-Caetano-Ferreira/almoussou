import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// public/ (sw.js, manifest.webmanifest, icons/) é copiado como está para a raiz do build.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
