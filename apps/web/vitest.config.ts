import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

/**
 * Test settings for apps/web. This file is separate from vite.config.ts on purpose: the app's Vite
 * config loads vinext and the Cloudflare plugin, which tests do not need.
 */
export default defineConfig({
  // Same `@/` alias as tsconfig.json, so tests import files the way the app does.
  // `@test/` is apps/test, the screens being designed (web patch 659, apps/test/README.md); its tests run here, and
  // `dedupe` gives its files this app's one copy of React and Vitest.
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)), '@test': fileURLToPath(new URL('../test', import.meta.url)) },
    dedupe: ['react', 'react-dom', 'vitest'],
  },
  // tsconfig keeps JSX as written ("preserve") for the app build; tests need it compiled.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    // CSS modules are processed so components receive real class names in tests.
    css: { include: [/\.module\.css$/] },
    include: ['lib/**/*.test.ts', 'components/**/*.test.{ts,tsx}', 'features/**/*.test.{ts,tsx}', '../test/**/*.test.{ts,tsx}'],
    // apps/test's own node_modules hold packages' tests, which are not ours.
    exclude: [...configDefaults.exclude, '../test/node_modules/**'],
  },
})
