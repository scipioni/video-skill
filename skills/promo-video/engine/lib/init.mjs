// promo init [dir]
//
// The skeleton of a project's promo folder (default ./promo): storyboard.json, scenes.js, hooks.mjs, README.md,
// .gitignore. Existing files are never overwritten.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ENGINE, parseArgs } from './board.mjs';

export async function main(argv) {
  const { pos } = parseArgs(argv);
  const dir = path.resolve(pos[0] || 'promo');
  const tpl = path.join(ENGINE, '..', 'templates', 'promo');
  await fs.mkdir(dir, { recursive: true });
  for (const name of await fs.readdir(tpl)) {
    const dest = path.join(dir, name === 'gitignore' ? '.gitignore' : name);
    try { await fs.access(dest); console.log(`  kept    ${dest}`); continue; } catch { /* new */ }
    await fs.cp(path.join(tpl, name), dest, { recursive: true });
    console.log(`  created ${dest}`);
  }
  console.log(`\nnext: edit ${path.relative(process.cwd(), dir) || '.'}/storyboard.json (site, brand, voice, shots, timeline), then promo check`);
}
