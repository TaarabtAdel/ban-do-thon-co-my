import { build } from 'vite';
import { copyFileSync } from 'node:fs';

const outDir = 'backend/public/build/map';
await build({
  configFile: false,
  publicDir: false,
  base: './',
  build: {
    outDir,
    lib: { entry: 'src/adminMap.js', formats: ['es'], fileName: () => 'editor.js', cssFileName: 'editor' },
  },
});
copyFileSync('public/maplibre-gl-worker.mjs', outDir + '/worker.js');
