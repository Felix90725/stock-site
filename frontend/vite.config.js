import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Vite 設定：開發時開在 http://localhost:5173
export default defineConfig({
  plugins: [vue()],
  server: { port: 5173, strictPort: true },
});
