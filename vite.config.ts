import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Rutas relativas: el mismo build sirve en GitHub Pages (/LA_RONDA/) y en cualquier otro hosting.
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/*.test.ts'], globalSetup: './tests/preparar-seed.ts' },
});
