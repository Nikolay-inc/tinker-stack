/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  // На GitHub Pages игра живёт по адресу /tinker-stack/; dev-сервер — в корне, vite preview — как на Pages.
  base: command === 'build' || isPreview ? '/tinker-stack/' : '/',
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}));
