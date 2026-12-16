// Frame shots: one screenshot per frame, the page set to the frame's time. The video's time is the frames', not the
// clock's: an app may take as long as it needs between two frames, and the shot comes out the same every time.
//
// shot: {id, mode: "frames", duration (s), path, viewport [w, h] (CSS px, default 1920 x the video's aspect),
//        scale (default: video width / viewport width, so a frame is drawn at the output's size), mobile, clip,
//        canvas, setup[], actions[] (each with `t`, seconds of the shot), keys[], animations, settle_ms}
//
//   clip: <target> | [x, y, w, h]   film only that part of the page (e.g. the photo, the map)
//   canvas: <target>                what a point target [fx, fy] is a fraction of (default the viewport)
//   keys: [{t, ...values, ease}]    keyframes for hooks.frame(): api.sample(keys, t) interpolates them
//   follow_mouse: true              the real mouse follows the drawn cursor frame by frame (hover effects of the
//                                   app, e.g. a label under the pointer); otherwise it moves only for an action
//   animations: "frame" (default)   the page's CSS animations and transitions paused and set to the frame's time;
//               "live"              left running on the clock
//
// Timed actions ({t, ...}): the same as in screencast shots, run when the shot reaches `t`, plus:
//   {t, click|tap: <target> | [fx, fy], move?}    the drawn cursor sets off `move` s before (default 0.7), the click
//                                                lands at t
//   {t, hover: <target>, move?}                  the cursor (and the real mouse) goes there
//   {t, type: "text", into, cps?}                typed over the following frames, cps characters a second (default 10)
//   {t, range: <target>, from, to, dur}          a slider moved from `from` to `to` in dur s
//   {t, wheel: dy, dur?}                         the page scrolled by dy pixels over dur s (default 0.8)
//   {t, cursor: "hide" | "show"}                 the drawn cursor disappears (the page went full screen) or comes back
//   settle: ms                                   real time given to the app after an action (default 300)
// hooks.open(page, shot, api) runs after setup; hooks.frame(page, shot, t, api) before every frame (the place to
// drive the app's own state, e.g. a 3D camera from api.sample(shot.keys, t)); hooks.ready(page, shot, t, api) is
// awaited before every screenshot (tiles loaded, a canvas drawn).
import fs from 'node:fs/promises';
import path from 'node:path';
import { locate, box } from './targets.mjs';
import { openContext, siteUrl } from './capture.mjs';
import { runActions } from './screencast.mjs';
import { EASE, sample } from '../compose/keys.js';

const POINTER = ['click', 'tap', 'hover'];

// Where the compositor draws the cursor at time t (the same rule as cursorAt in compose.js), in the frame's pixels.
function cursorPos(marks, t) {
  const pts = marks.filter((m) => m.box && (m.kind === 'click' || m.kind === 'hover'));
  if (!pts.length) return null;
  const c = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
  let pos = [c(pts[0].box)[0] + 220, c(pts[0].box)[1] + 160];
  for (const m of pts) {
    const tr = m.travel ?? 0.55;
    if (t >= m.t + tr) { pos = c(m.box); continue; }
    if (t > m.t) { const p = EASE.inOut((t - m.t) / tr); pos = [pos[0] + (c(m.box)[0] - pos[0]) * p, pos[1] + (c(m.box)[1] - pos[1]) * p]; }
    break;
  }
  return pos;
}

export async function captureFrames(browser, board, hooks, P, shot) {
  const fps = shot.fps || board.video.fps;
  const { width: VW, height: VH } = board.video;
  const [cw, ch] = shot.viewport || board.capture?.frames_viewport || [1920, Math.round((1920 * VH) / VW)];
  const scale = shot.scale || VW / cw;
  const context = await openContext(browser, board, hooks, shot, { scale, viewport: [cw, ch] });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(`  [${shot.id}] page error:`, e.message));
  const api = { page, board, shot, sample, EASE, locate: (t) => locate(page, t), box, wait: (ms) => page.waitForTimeout(ms),
    log: (...a) => console.log(`  [${shot.id}]`, ...a) };
  const fail = async (e) => {
    await fs.mkdir('out', { recursive: true });
    await page.screenshot({ path: `out/failed-${shot.id}.png` }).catch(() => {});
    await context.close();
    throw e;
  };
  let clip = null;
  try {
    await page.goto(siteUrl(board, shot.path || '/'));
    await page.waitForLoadState('load').catch(() => {});
    await runActions(page, shot.setup || [], { board, hooks, shot, clock: null, marks: [] });
    if (hooks.open) await hooks.open(page, shot, api);
    if (shot.clip) {
      const b = Array.isArray(shot.clip) ? shot.clip : await box(locate(page, shot.clip));
      if (!b) throw new Error(`clip ${JSON.stringify(shot.clip)} is not on screen`);
      clip = { x: b[0], y: b[1], width: b[2], height: b[3] };
    }
  } catch (e) { await fail(e); }

  // A point of the page for a target: a locator's centre (or {fx, fy} inside it), or [fx, fy] of the canvas.
  const pointOf = async (t) => {
    if (Array.isArray(t)) {
      const c = shot.canvas ? await box(locate(page, shot.canvas)) : [0, 0, cw, ch];
      return { x: c[0] + c[2] * t[0], y: c[1] + c[3] * t[1], box: [c[0] + c[2] * t[0] - 2, c[1] + c[3] * t[1] - 2, 4, 4] };
    }
    const loc = locate(page, t);
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const b = await box(loc);
    if (!b) throw new Error(`target ${JSON.stringify(t)} is not on screen`);
    return { x: b[0] + b[2] * (t.fx ?? 0.5), y: b[1] + b[3] * (t.fy ?? 0.5), box: b };
  };
  // Marks are in the frame's own pixels: a clipped shot's boxes are moved by the clip's corner.
  const local = (b) => (b && clip ? [b[0] - clip.x, b[1] - clip.y, b[2], b[3]] : b);
  const marks = [];
  const acts = (shot.actions || []).map((a) => ({ ...a })).sort((a, b) => a.t - b.t);
  const frames = Math.round(shot.duration * fps);
  const dir = path.join(P.shots, shot.id);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const live = shot.animations === 'live';
  console.log(`${shot.id}: frames ${shot.person ? `${shot.person} ` : ''}${shot.path || '/'} (${frames})`);
  try {
    for (let i = 0; i < frames; i++) {
      const t = i / fps;
      if (hooks.frame) await hooks.frame(page, shot, t, api);
      // the cursor sets off `move` seconds before a pointer action (or the click into a field before typing)
      for (const a of acts) {
        const kind = POINTER.find((k) => a[k] !== undefined) || (a.type !== undefined && a.into ? 'type' : null);
        if (a.done || !kind || a.announced || t < a.t - (a.move ?? 0.7)) continue;
        a.announced = true;
        a.at = await pointOf(a[kind === 'type' ? 'into' : kind]);
        marks.push({ t: Math.max(0, a.t - (a.move ?? 0.7)), kind: a.hover !== undefined ? 'hover' : 'click', box: local(a.at.box), name: a.name, travel: a.move ?? 0.7 });
      }
      for (const a of acts) {
        if (a.done) continue;
        if (t < a.t) break;
        if (a.click !== undefined || a.tap !== undefined) {
          marks.push({ t: a.t, kind: 'press', box: local(a.at.box) });
          await page.mouse.click(a.at.x, a.at.y);
          a.done = true;
        } else if (a.hover !== undefined) {
          await page.mouse.move(a.at.x, a.at.y, { steps: 4 });
          a.done = true;
        } else if (a.type !== undefined) {
          const n = Math.min(a.type.length, Math.floor((t - a.t) * (a.cps || 10)) + 1);
          if (!a.typed && a.into) marks.push({ t: a.t, kind: 'press', box: local(a.at.box) });
          if (n !== a.typed) { await (a.into ? locate(page, a.into).fill(a.type.slice(0, n)) : page.keyboard.type(a.type.slice(a.typed || 0, n))); a.typed = n; }
          if (n >= a.type.length) a.done = true;
          continue;
        } else if (a.range !== undefined) {
          const p = EASE.inOut(Math.min(1, (t - a.t) / (a.dur || 1)));
          await locate(page, a.range).evaluate((el, v) => {
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            set.call(el, String(v));
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }, a.from + (a.to - a.from) * p);
          if (p >= 1) a.done = true;
          continue;
        } else if (a.wheel !== undefined) {
          const p = EASE.inOut(Math.min(1, (t - a.t) / (a.dur || 0.8)));
          const y = a.wheel * p;
          await page.mouse.wheel(0, y - (a.scrolled || 0));
          a.scrolled = y;
          if (p >= 1) a.done = true;
          continue;
        } else if (a.cursor) {
          marks.push({ t: a.t, kind: 'cursor', hidden: a.cursor === 'hide' });
          a.done = true;
        } else {
          if (a.mark) marks.push({ t: a.t, kind: 'mark', name: a.mark, box: a.box ? local(await box(locate(page, a.box))) : null });
          else await runActions(page, [Object.fromEntries(Object.entries(a).filter(([k]) => !['t', 'settle'].includes(k)))],
            { board, hooks, shot, clock: null, marks: [] });
          a.done = true;
        }
        await page.waitForTimeout(a.settle ?? 300);
      }
      if (shot.follow_mouse) {
        const p = cursorPos(marks, t);
        if (p) await page.mouse.move(p[0] + (clip ? clip.x : 0), p[1] + (clip ? clip.y : 0));
      }
      if (!live) {
        // CSS animations and transitions at the frame's time, each from when it was first seen
        await page.evaluate((ft) => {
          const seen = (window.__promoAnims ||= new WeakMap());
          for (const an of document.getAnimations()) {
            if (!seen.has(an)) seen.set(an, ft);
            an.pause();
            an.currentTime = (ft - seen.get(an)) * 1000;
          }
        }, t);
      }
      if (hooks.ready) await hooks.ready(page, shot, t, api);
      else await page.waitForTimeout(shot.settle_ms ?? 16);
      await page.screenshot({ path: path.join(dir, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92, ...(clip ? { clip } : {}) });
      if (process.stdout.isTTY && i % fps === 0) process.stdout.write(`\r  ${shot.id}: ${i}/${frames}`);
    }
  } catch (e) { process.stdout.write('\n'); await fail(e); }
  const size = clip ? [clip.width, clip.height] : [cw, ch];
  await fs.writeFile(path.join(dir, 'shot.json'), JSON.stringify({ id: shot.id, mode: 'frames', fps, frames, duration: shot.duration,
    size, scale, marks: marks.map((m) => ({ ...m, t: Math.round(m.t * 1000) / 1000 })), keys: shot.keys || [] }, null, 2));
  console.log(`\r  ${shot.id}: ${frames} frames, ${marks.length} marks`);
  await context.close();
}
