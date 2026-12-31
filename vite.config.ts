import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => ({
  // GitHub Pages project site: /<repository-name>/
  base: process.env.BASE_PATH || loadEnv(mode, process.cwd(), '').BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
}));
