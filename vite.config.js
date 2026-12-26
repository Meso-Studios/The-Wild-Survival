import { defineConfig } from 'vite';
export default defineConfig({ base: './', worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 3000 }, server: { port: 5173, host: '127.0.0.1', fs: { allow: ['/home/claude'] } } });
