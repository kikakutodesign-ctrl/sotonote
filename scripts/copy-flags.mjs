// 使う国の国旗 SVG だけを flag-icons（MIT）から public/flags/ へ写す。npm run dev / build の前に自動で動く。
import { mkdir, copyFile, readdir, rm } from 'node:fs/promises';
import { COUNTRIES } from './countries.mjs';

const src = new URL('../node_modules/flag-icons/flags/4x3/', import.meta.url);
const dest = new URL('../public/flags/', import.meta.url);
await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
const codes = [...new Set(Object.values(COUNTRIES).map((c) => c.code))];
for (const code of codes) await copyFile(new URL(`${code}.svg`, src), new URL(`${code}.svg`, dest));
console.log(`国旗 ${(await readdir(dest)).length} 件を public/flags/ に用意しました`);
