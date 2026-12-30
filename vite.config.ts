import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  root: 'website',
  plugins: [vue()],
  server: {
    port: 5175,
    allowedHosts: ['7ai-bot.aviham.web.id'],
    proxy: { '/api': 'http://localhost:3000' },
  },
});
