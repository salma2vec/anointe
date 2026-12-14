import { readdirSync } from 'node:fs';

export function productionWorkletAssets() {
  return readdirSync(new URL('../dist/assets/', import.meta.url))
    .filter((name) => /^AudioWorkletProcessor-.*\.js$/.test(name))
    .map((name) => `/assets/${name}`);
}
