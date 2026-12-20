import { build } from 'vite';
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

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
const read = file => JSON.parse(readFileSync('public/data/' + file, 'utf8').replace(/^\uFEFF/, ''));
const landmarks = {};
for (const file of readdirSync('public/data').filter(name => name.startsWith('Layer') && name.endsWith('.geojson'))) {
  for (const { properties } of read(file).features) {
    if (properties.standaloneLabel) landmarks[properties.HouseNumber] = properties.Name;
  }
}
writeFileSync(outDir + '/village.json', JSON.stringify({
  landmarks, gates: read('Gates.geojson').features, lines: read('co-my-lines.geojson')
}));
