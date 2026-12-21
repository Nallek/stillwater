import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: { input: { main: 'index.html', models: 'models.html' } },
  },
  server: {
    host: '0.0.0.0',
    port: 5175,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5175,
  },
});
