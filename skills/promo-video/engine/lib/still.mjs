// promo still <path> [--as person] [--out f.png] [--wait ms] [--full] [--dark] [--viewport 1600x900] [--board f.json]
//
// A screenshot of a page of the app as one of its people (hooks.signIn), with what is hidden on film hidden: to
// explore the app, choose what to film and try framings before writing the shots.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadBoard, parseArgs, chromePath } from './board.mjs';
import { openContext, siteUrl } from './capture.mjs';

export async function main(argv) {
  const { pos, opts } = parseArgs(argv, ['full', 'dark']);
  const { board, hooks } = await loadBoard(opts.board);
  const where = pos[0] || '/';
  const viewport = opts.viewport ? opts.viewport.split('x').map(Number) : board.capture?.viewport || [1600, 900];
  const out = opts.out || `out/still-${(opts.as ? opts.as + '-' : '') + where.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'root'}.png`;
  const browser = await chromium.launch({ executablePath: chromePath(board) });
  try {
    const context = await openContext(browser, board, hooks, { id: 'still', person: opts.as, dark: opts.dark }, { scale: Number(opts.scale || 1), viewport });
    const page = await context.newPage();
    await page.goto(siteUrl(board, where));
    await page.waitForLoadState('load').catch(() => {});
    await page.waitForTimeout(Number(opts.wait || 3000));
    await fs.mkdir(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, fullPage: !!opts.full });
    console.log(out);
  } finally { await browser.close(); }
}
