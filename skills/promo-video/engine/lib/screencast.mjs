// Screencast shots: the app used in real time, filmed through Chrome's screencast and resampled to a fixed frame rate.
//
// Actions (shot.setup runs before the recording, shot.actions during it, in order):
//   {wait: ms}                              pause
//   {goto: "/path"}                         navigate (relative to the site, or an absolute address)
//   {follow: <target>}                      open the href of a link (links that open a new tab)
//   {waitFor: <target>, timeout?, state?}   wait until it is visible (state: "hidden" to wait for it to go)
//   {click|tap: <target>, travel?, position?} the drawn cursor travels there (travel ms, default 650), then a real click;
//                                           a target [fx, fy] is a point of shot.canvas (a target) or of the viewport
//   {hover: <target>, travel?}              the cursor travels there and the real mouse moves over it
//   {type: "text", into?: <target>, cps?}   types character by character (cps characters a second, default 14)
//   {fill: "text", into: <target>}          sets a field at once
//   {press: "Control+Enter"}                a key
//   {select: <target>, label|value}         chooses an option of a <select>
//   {scroll: <target>, block?, settle?}     brings an element into view, smoothly
//   {wheel: dy}                             scrolls the page by dy pixels, smoothly
//   {mark: "name", box?: <target>}          remembers a time (and a box) by name, for zooms, spotlights, `time`
//   {cursor: "hide" | "show"}               the drawn cursor disappears (e.g. the page went full screen) or comes back
//   {ifVisible: <target>}                   clicks it only when it is there (a cookie bar, a tip)
//   {css: "..."}                            adds a style to the page
//   {eval: "js"}                            runs code in the page
//   {<name>: ...}                           a project action: hooks.actions[name](page, action, api)
// Any action may carry `name`: its mark gets that name (camera keys and spotlights point at it).
// A <target> is described in targets.mjs.
import fs from 'node:fs/promises';
import path from 'node:path';
import { locate, box } from './targets.mjs';
import { openContext, siteUrl } from './capture.mjs';

export async function runActions(page, actions, { board, hooks, shot, clock, marks }) {
  const now = () => (clock ? (Date.now() - clock.t0) / 1000 : 0);
  const note = (m) => { if (clock) marks.push({ t: now(), ...m }); };
  const api = { page, board, shot, note, now, locate: (t) => locate(page, t), box, wait: (ms) => page.waitForTimeout(ms), log: (...a) => console.log(`  [${shot.id}]`, ...a) };
  for (const a of actions) {
    const custom = Object.keys(a).find((k) => hooks.actions?.[k]);
    if (custom) { await hooks.actions[custom](page, a, api); continue; }
    if (a.wait !== undefined) await page.waitForTimeout(a.wait);
    else if (a.goto) { await page.goto(siteUrl(board, a.goto)); await page.waitForLoadState('load').catch(() => {}); }
    else if (a.follow) {
      const href = await locate(page, a.follow).getAttribute('href');
      await page.goto(new URL(href, page.url()).href);
      await page.waitForLoadState('load').catch(() => {});
    } else if (a.waitFor) {
      await locate(page, a.waitFor).waitFor({ state: a.state || 'visible', timeout: a.timeout ?? 120000 });
    } else if ((a.click || a.tap || a.hover) && Array.isArray(a.click || a.tap || a.hover)) {
      const [fx, fy] = a.click || a.tap || a.hover;
      const vp = page.viewportSize();
      const c = shot.canvas ? await box(locate(page, shot.canvas)) : [0, 0, vp.width, vp.height];
      if (!c) throw new Error(`canvas ${JSON.stringify(shot.canvas)} is not on screen`);
      const x = c[0] + c[2] * fx, y = c[1] + c[3] * fy, b = [x - 2, y - 2, 4, 4];
      const travel = (a.travel ?? 650) / 1000;
      note({ kind: a.hover ? 'hover' : 'click', box: b, name: a.name, travel });
      await page.mouse.move(x, y, { steps: 12 });
      if (clock) await page.waitForTimeout(travel * 1000);
      if (!a.hover) { note({ kind: 'press', box: b }); await page.mouse.click(x, y); }
    } else if (a.click || a.tap || a.hover) {
      const loc = locate(page, a.click || a.tap || a.hover);
      await loc.scrollIntoViewIfNeeded();
      const b = await box(loc);
      const travel = (a.travel ?? 650) / 1000;
      note({ kind: a.hover ? 'hover' : 'click', box: b, name: a.name, travel });
      if (b) await page.mouse.move(b[0] + b[2] / 2, b[1] + b[3] / 2, { steps: 12 });
      await page.waitForTimeout(travel * 1000);  // the drawn cursor travels there meanwhile
      if (!a.hover) { note({ kind: 'press', box: b }); await loc.click(a.position ? { position: a.position } : {}); }
    } else if (a.type !== undefined) {
      if (a.into) {
        const loc = locate(page, a.into);
        note({ kind: 'click', box: await box(loc), name: a.name, travel: 0.5 });
        await page.waitForTimeout(500);
        await loc.click();
      }
      note({ kind: 'type', text: a.type, name: a.into ? undefined : a.name });
      await page.keyboard.type(a.type, { delay: 1000 / (a.cps ?? 14) });
    } else if (a.fill !== undefined) {
      await locate(page, a.into).fill(a.fill);
    } else if (a.press) { note({ kind: 'key', key: a.press, name: a.name }); await page.keyboard.press(a.press); }
    else if (a.select) {
      const loc = locate(page, a.select);
      note({ kind: 'click', box: await box(loc), name: a.name, travel: 0.6 });
      await page.waitForTimeout(600);
      note({ kind: 'press', box: await box(loc) });
      await loc.selectOption(a.label !== undefined ? { label: a.label } : a.value);
    } else if (a.scroll) {
      const loc = locate(page, a.scroll);
      await loc.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), a.block || 'center');
      await page.waitForTimeout(a.settle ?? 1200);
    } else if (a.wheel) {
      const steps = 30;
      for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, a.wheel / steps); await page.waitForTimeout(16); }
      await page.waitForTimeout(400);
    } else if (a.cursor) {
      note({ kind: 'cursor', hidden: a.cursor === 'hide' });
    } else if (a.mark) {
      note({ kind: 'mark', name: a.mark, box: a.box ? await box(locate(page, a.box)) : null });
    } else if (a.ifVisible) {
      const loc = locate(page, a.ifVisible);
      if (await loc.isVisible().catch(() => false)) await loc.click();
    } else if (a.css) await page.addStyleTag({ content: a.css });
    else if (a.eval) await page.evaluate(a.eval);
    else throw new Error(`unknown action ${JSON.stringify(a)}`);
  }
}

export async function captureScreencast(browser, board, hooks, P, shot) {
  const cap = board.capture || {};
  const FPS = shot.fps || cap.fps || board.video.fps;
  const [w, h] = shot.viewport || cap.viewport || [1600, 900];
  const scale = shot.scale || cap.scale || 2;
  const context = await openContext(browser, board, hooks, shot, { scale, viewport: [w, h] });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(`  [${shot.id}] page error:`, e.message));
  const ctx = { board, hooks, shot, clock: null, marks: [] };
  try {
    await page.goto(siteUrl(board, shot.path || '/'));
    await page.waitForLoadState('load').catch(() => {});
    await runActions(page, shot.setup || [], ctx);
    await page.waitForTimeout(shot.warmup_ms ?? 1500);
  } catch (e) {
    await fs.mkdir('out', { recursive: true });
    await page.screenshot({ path: `out/failed-${shot.id}.png` }).catch(() => {});
    await context.close();
    throw e;
  }

  const cdp = await context.newCDPSession(page);
  const raw = [];
  cdp.on('Page.screencastFrame', (f) => {
    // at most one frame per output frame slot (the latest), so long shots keep little in memory
    const slot = Math.floor(f.metadata.timestamp * FPS);
    const prev = raw[raw.length - 1];
    if (prev && prev.slot === slot) { prev.data = f.data; prev.ts = f.metadata.timestamp; }
    else raw.push({ slot, ts: f.metadata.timestamp, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: w * scale, maxHeight: h * scale, everyNthFrame: 1 });
  // a repaint, so the first frame exists even on a still page
  await page.evaluate(() => { document.body.style.outline = '0 solid transparent'; });
  await page.waitForTimeout(200);
  ctx.clock = { t0: Date.now() };
  const t0ts = Date.now() / 1000;
  console.log(`${shot.id}: ${shot.person ? `${shot.person} ` : ''}${shot.path || '/'}`);
  try {
    await runActions(page, shot.actions || [], ctx);
  } catch (e) {
    await fs.mkdir('out', { recursive: true });
    await page.screenshot({ path: `out/failed-${shot.id}.png` }).catch(() => {});
    await cdp.send('Page.stopScreencast').catch(() => {});
    await context.close();
    throw e;
  }
  await page.waitForTimeout((shot.tail ?? 1.5) * 1000);
  await page.evaluate(() => { document.body.style.outline = '1px solid transparent'; });
  await page.waitForTimeout(150);
  await cdp.send('Page.stopScreencast');
  const duration = (Date.now() - ctx.clock.t0) / 1000;
  const marks = ctx.marks.map((m) => ({ ...m, t: Math.round(m.t * 1000) / 1000 }));
  if (!raw.length) { await context.close(); throw new Error('no screencast frames'); }

  // Resample: for each output frame, the last screencast frame at or before its time (repeats are hard links).
  const dir = path.join(P.shots, shot.id);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  raw.sort((a, b) => a.ts - b.ts);
  const frames = Math.round(duration * FPS);
  let j = 0;
  let written = null;
  for (let i = 0; i < frames; i++) {
    const t = t0ts + i / FPS;
    while (j + 1 < raw.length && raw[j + 1].ts <= t) j++;
    const name = path.join(dir, `${String(i).padStart(5, '0')}.jpg`);
    if (written === j) await fs.link(path.join(dir, `${String(i - 1).padStart(5, '0')}.jpg`), name);
    else await fs.writeFile(name, Buffer.from(raw[j].data, 'base64'));
    written = j;
  }
  await fs.writeFile(path.join(dir, 'shot.json'), JSON.stringify({ id: shot.id, mode: 'screencast', fps: FPS, frames, duration,
    size: [w, h], scale, marks, keys: shot.keys || [] }, null, 2));
  console.log(`  ${frames} frames, ${duration.toFixed(1)} s, ${raw.length} screencast frames, ${marks.length} marks`);
  await context.close();
}
