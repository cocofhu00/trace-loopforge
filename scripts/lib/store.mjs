import { mkdir, readFile, writeFile } from 'node:fs/promises';

export const root = new URL('../../', import.meta.url);
export const dataDir = new URL(`${process.env.DATA_DIR || 'data'}/`, root);
export const target = { owner: process.env.TARGET_OWNER || 'Tencent', name: process.env.TARGET_REPO || 'LoopForge' };
export const token = () => process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

export async function readJson(name, fallback, base = dataDir) {
  try {
    return JSON.parse(await readFile(new URL(name, base), 'utf8'));
  } catch {
    return fallback;
  }
}

export async function writeJson(name, value, { pretty = false, base = dataDir } = {}) {
  const url = new URL(name, base);
  await mkdir(new URL('./', url), { recursive: true });
  await writeFile(url, pretty ? `${JSON.stringify(value, null, 1)}\n` : JSON.stringify(value));
}
