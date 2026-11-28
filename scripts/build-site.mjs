import {cp, mkdir, readdir, rm, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const dist = new URL('../dist/', import.meta.url);
const client = new URL('client/', dist);
const server = new URL('server/', dist);

await rm(client, {recursive: true, force: true});
await rm(server, {recursive: true, force: true});
await mkdir(client, {recursive: true});
await mkdir(server, {recursive: true});

for (const entry of await readdir(dist, {withFileTypes: true})) {
  const name = entry.name;
  const publicFile = entry.isFile() && (name === 'index.html' || /\.(?:css|js|txt)$/.test(name));
  if (publicFile || (entry.isDirectory() && name === 'assets')) {
    await cp(new URL(name, dist), new URL(name, client), {recursive: true});
  }
}

await build({
  entryPoints: [fileURLToPath(new URL('../worker/index.js', import.meta.url))],
  outfile: fileURLToPath(new URL('index.js', server)),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
});

await writeFile(new URL('wrangler.json', server), JSON.stringify({
  main: 'index.js',
  compatibility_date: '2026-05-15',
  assets: {directory: '../client', binding: 'ASSETS'},
}, null, 2) + '\n');
