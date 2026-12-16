// promo capture [storyboard.json] [--only a,b] [--jobs n]
//
// Films every shot of the storyboard into <shots_dir>/<id>/00000.jpg ... and shot.json
// {id, mode, fps, frames, duration, size, scale, marks, keys}. Two modes, by shot.mode:
//
//   "screencast" (default)  the app used in real time, as a person would (Chrome's screencast, resampled to a fixed
//                           frame rate). Waits, typing and server answers take their real time; the montage speeds
//                           them up with the clip's `time`. For web apps with a backend (agents, forms, dashboards).
//   "frames"                one screenshot per frame: the page's state is set for the frame's time (timed actions,
//                           CSS animations paused at that time, hooks.frame() for the app's own state, e.g. a WebGL
//                           camera), so the shot is exact and reproducible. For viewers, canvases, animations.
//
// marks: what the compositor needs to draw the cursor, the clicks, the zooms and the spotlights: for every action
// with a target, its time (s from the start of the shot) and the target's box in CSS pixels of the page.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadBoard, parseArgs, chromePath } from './board.mjs';
import { captureScreencast } from './screencast.mjs';
import { captureFrames } from './frames.mjs';

export async function main(argv) {
  const { pos, opts } = parseArgs(argv);
  const { board, hooks, P } = await loadBoard(pos[0]);
  const only = opts.only?.split(',');
  const todo = board.shots.filter((s) => !only || only.includes(s.id));
  if (only) for (const id of only) if (!board.shots.some((s) => s.id === id)) console.error(`no shot "${id}" in the storyboard`);
  // GPU on: WebGL apps need it, and the frames come faster. capture.gpu: false for a machine without one.
  const gpu = board.capture?.gpu === false ? [] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'];
  const browser = await chromium.launch({ executablePath: chromePath(board),
    args: ['--hide-scrollbars', '--force-color-profile=srgb', ...gpu, ...(board.capture?.chrome_args || [])] });
  await fs.mkdir(P.shots, { recursive: true });
  const t0 = Date.now();
  let failed = 0;
  const one = async (shot) => {
    try {
      if ((shot.mode || 'screencast') === 'frames') await captureFrames(browser, board, hooks, P, shot);
      else await captureScreencast(browser, board, hooks, P, shot);
    } catch (e) {
      failed++;
      console.error(`  [${shot.id}] failed: ${e.message.split('\n')[0]}  (screenshot: out/failed-${shot.id}.png)`);
    }
  };
  // Screencast shots run one at a time (real time, and the app under test is shared); frame shots in parallel.
  const frames = todo.filter((s) => s.mode === 'frames');
  const live = todo.filter((s) => s.mode !== 'frames');
  const jobs = Math.max(1, Number(opts.jobs || 3));
  await Promise.all([
    (async () => { for (const s of live) await one(s); })(),
    ...Array.from({ length: Math.min(jobs, frames.length) }, async () => { for (let s = frames.shift(); s; s = frames.shift()) await one(s); }),
  ]);
  await browser.close();
  console.log(`${todo.length - failed}/${todo.length} shots in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (failed) process.exitCode = 1;
}

// A browser context as the storyboard wants it, signed in as the shot's person, with what is hidden on film hidden.
export async function openContext(browser, board, hooks, shot, { scale, viewport }) {
  const cap = board.capture || {};
  const context = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: scale,
    colorScheme: shot.dark ?? cap.dark ? 'dark' : 'light',
    locale: cap.locale || 'it-IT', timezoneId: cap.timezone || 'Europe/Rome', reducedMotion: 'no-preference',
    ...(shot.mobile ? { isMobile: true, hasTouch: true } : {}),
  });
  const { hideOnFilm } = await import('./targets.mjs');
  await hideOnFilm(context, { hide: [...(cap.hide || []), ...(shot.hide || [])], hide_text: [...(cap.hide_text || []), ...(shot.hide_text || [])] });
  // no red squiggles under typed text: the spell checker is off unless capture.spellcheck is true
  if (cap.spellcheck !== true) {
    await context.addInitScript(() => {
      const off = () => document.documentElement?.setAttribute('spellcheck', 'false');
      off();
      document.addEventListener('DOMContentLoaded', off);
    });
  }
  if (cap.local_storage || shot.local_storage) {
    await context.addInitScript((kv) => { try { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); } catch { /* none */ } },
      { ...(cap.local_storage || {}), ...(shot.local_storage || {}) });
  }
  if (hooks.prepare) await hooks.prepare(context, board, shot);
  if (shot.person && hooks.signIn) await hooks.signIn(context, board, shot.person);
  return context;
}

// site: an address (http://127.0.0.1:3000) or a folder of a static site or build ("../dist"), opened as file://.
export function siteUrl(board, p) {
  if (/^(https?|file):/.test(p)) return p;
  let site = board.site || '';
  if (site && !/^[a-z]+:/.test(site)) site = pathToFileURL(path.resolve(site)).href;
  site = site.replace(/\/$/, '');
  return `${site}${p === '/' && site.startsWith('file:') ? '/index.html' : p}`;
}
