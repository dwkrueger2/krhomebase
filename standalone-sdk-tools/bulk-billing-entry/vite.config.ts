// file: vite.config.ts
/**
 * Builds the tool for one place at a time: `--mode sandbox` (the tool sandbox, made-up data) or `--mode live`
 * (krhomebase.com). The mode decides which KR Homebase address the page trusts (`src/tool.ts`) and is written into
 * `dist/build.json`, which the Worker compares with its own setting, so a sandbox build can never be served as live.
 */
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import packageJson from './package.json' with { type: 'json' }

function buildRecord(mode: string): Plugin {
  return {
    name: 'build-record',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ mode, version: packageJson.version, patchNum: packageJson.patchNum }) })
    },
  }
}

export default defineConfig(({ mode, command }) => {
  if (command === 'build' && mode !== 'sandbox' && mode !== 'live') throw new Error('Build with --mode sandbox or --mode live.')
  return {
    plugins: [react(), tailwindcss(), buildRecord(mode)],
    define: { __TOOL_MODE__: JSON.stringify(mode === 'live' ? 'live' : 'sandbox'), __TOOL_VERSION__: JSON.stringify(`${packageJson.version} p${packageJson.patchNum}`) },
    build: { target: 'es2022' },
  }
})
