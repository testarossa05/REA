import { readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 기본 모드: Electron(file://)에서 읽는 dist/
// single 모드: 설치 없이 브라우저로 여는 단일 HTML(dist-single/index.html)
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    define: { __VERSION__: JSON.stringify(version) },
    plugins: [preact(), ...(single ? [viteSingleFile()] : [])],
    build: {
      outDir: single ? 'dist-single' : 'dist',
      target: 'es2022',
      assetsInlineLimit: single ? 100_000_000 : 4096,
      chunkSizeWarningLimit: 3000,
      modulePreload: false,
    },
    server: { port: 5173, strictPort: true },
    test: { testTimeout: 60_000 },
  };
});
