#!/usr/bin/env node
// Assembles the static site into _site/ (web/ + the public data files).
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dataDir, root } from './lib/store.mjs';

const out = new URL('_site/', root);
const PUBLIC = { 'summary.json': null, 'snapshots.json': [], 'reports.json': [], 'alerts-sent.json': { ids: [], issues: [] } };

await rm(out, { recursive: true, force: true });
await cp(new URL('web/', root), out, { recursive: true });
await mkdir(new URL('data/', out), { recursive: true });
for (const [name, fallback] of Object.entries(PUBLIC)) {
  const src = new URL(name, dataDir);
  if (existsSync(src)) await cp(src, new URL(`data/${name}`, out));
  else if (fallback) await writeFile(new URL(`data/${name}`, out), JSON.stringify(fallback));
}
await writeFile(new URL('.nojekyll', out), '');
console.log(`站点已生成：${out.pathname}`);
