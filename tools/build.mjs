// dist/pedalconnect.js: the whole library in one file, for pages without modules (window.PedalConnect). _site/: the site, ready to upload.
import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';

const contents = ['index', 'panel', 'simulator', 'capture', 'analysis', 'fit'].map((name) => `export * from './src/${name}.js';`).join('\n');
await rm('dist', { recursive: true, force: true }); await rm('_site', { recursive: true, force: true });
await build({ stdin: { contents, resolveDir: '.' }, bundle: true, format: 'iife', globalName: 'PedalConnect', target: 'es2022', outfile: 'dist/pedalconnect.js', banner: { js: '/* PedalConnect, MIT License, (c) 2026 geromey */' }, logLevel: 'info' });
await cp('site', '_site', { recursive: true });
for (const folder of ['src', 'examples']) await cp(folder, `_site/${folder}`, { recursive: true });
