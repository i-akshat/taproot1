import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/taproot1/' : '/',
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['tests/js/**/*.test.js'] },
});