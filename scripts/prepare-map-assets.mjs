import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const packageFile = require.resolve('maplibre-gl/package.json');
const packageRoot = path.dirname(packageFile);
const [installed, project] = await Promise.all([
  readFile(packageFile, 'utf8').then(JSON.parse),
  readFile(path.join(projectRoot, 'package.json'), 'utf8').then(JSON.parse),
]);
const version = installed.version;

if (
  typeof version !== 'string' ||
  !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version) ||
  project.dependencies?.['maplibre-gl'] !== version
) {
  throw new Error('MapLibre must be installed at the exact version pinned in package.json.');
}

const assets = [
  ['dist/maplibre-gl-worker.mjs', 'maplibre-gl-worker.mjs'],
  ['dist/maplibre-gl-shared.mjs', 'maplibre-gl-shared.mjs'],
  ['LICENSE.txt', 'LICENSE.txt'],
];

await Promise.all(
  assets.map(async ([source]) => {
    const info = await stat(path.join(packageRoot, source));
    if (!info.isFile()) throw new Error(`Missing MapLibre asset: ${source}`);
  }),
);

// Keep upstream names and sibling paths intact. An installed shared placeholder
// may be empty when the worker bundle does not need a separate shared chunk.
const destination = path.join(projectRoot, 'public', 'vendor', 'maplibre', version);
await mkdir(destination, { recursive: true });
await Promise.all(
  assets.map(([source, filename]) =>
    copyFile(path.join(packageRoot, source), path.join(destination, filename)),
  ),
);

console.log(`Prepared MapLibre ${version} worker assets and license.`);
