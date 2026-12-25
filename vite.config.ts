import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
    watch: {
      ignored: ['**/public/reference/**'],
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        main: 'index.html',
        embed: 'examples/embed.html',
      },
      output: {
        manualChunks: {
          three: ['three'],
          gsap: ['gsap'],
          mediapipe: ['@mediapipe/tasks-vision'],
        },
      },
    },
  },
});
