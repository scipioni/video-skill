// promo render [storyboard.json] [--scale 0.5] [--still s] [--from s] [--to s] [--jobs n] [--cpu] [--out f] [--final]
//
// Draws the timeline over the captured shots with the compositor (engine/compose, plus the project's scenes.js) and
// encodes it with the soundtrack of `promo voice` (else the bare music, faded out).
//   --scale 0.5   a preview at half size (<out>/preview.mp4): minutes instead of tens of minutes
//   --still 42.5  one frame, <out>/still<-name>-42.5.png: look at it before rendering the whole video (several:
//                 --still 3,12.5,40; --out f.png for a single one)
//   --from/--to   a slice, in seconds
//   --jobs n      that many browsers draw stretches of the video side by side (default: a third of the cores, at most 8);
//                 the parts are joined without re-encoding
//   --cpu         draw in software (no GPU: about ten times slower)
//   --final       the whole video at full size is also copied to final/promo<-name>-<date>.mp4, with its contact sheet
//                 and its web version (promo web: final/promo<-name>-<date>-web.mp4, 1080p H.264)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ENGINE, loadBoard, parseArgs, readShot, usedShots, chromePath, today } from './board.mjs';
import { serve } from './serve.mjs';
import { sheet } from './sheet.mjs';
import { web } from './web.mjs';

export async function main(argv) {
  const { pos, opts } = parseArgs(argv, ['cpu', 'final']);
  const { board, P } = await loadBoard(pos[0]);
  const scale = Number(opts.scale || 1);
  const { width, height, fps } = board.video;
  const shots = {};
  for (const id of usedShots(board)) {
    try { shots[id] = await readShot(P, id, board); }
    catch { throw new Error(`shot "${id}" not captured: promo capture --only ${id}`); }
  }
  let lines = [];
  try { lines = JSON.parse(await fs.readFile(P.lines, 'utf8')); } catch { /* no voice yet */ }
  const hasScenes = await fs.access('scenes.js').then(() => true, () => false);
  const server = await serve({ '/engine/': ENGINE, '/project/': process.cwd() });

  // Chrome draws with the GPU: a 2560x1440 screenshot in ~0.13 s instead of ~1.5 s, the same pixels.
  const GPU = opts.cpu ? [] : ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-features=Vulkan'];
  // The stage is stage_width CSS pixels wide (default 1920) and as tall as the output's aspect; the device scale
  // factor draws it at the output's size, so every size stays proportional and sharp.
  const stageW = board.video.stage_width || (height > width ? 1080 : 1920);
  const stageH = Math.round((height * stageW) / width);
  async function openStage() {
    const browser = await chromium.launch({ executablePath: chromePath(board), args: GPU });
    const page = await browser.newPage({ viewport: { width: stageW, height: stageH }, deviceScaleFactor: (width / stageW) * scale });
    page.on('pageerror', (e) => console.error('page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    await page.goto(`${server.url}/engine/compose/index.html`);
    await page.waitForFunction(() => window.ready);
    const info = await page.evaluate(([b, s, o]) => window.setup(b, s, o), [board, shots,
      { project: '/project/', shotsDir: P.shots, scenes: hasScenes, lines }]);
    return { browser, page, ...info };
  }

  const first = await openStage();
  const { duration, frames } = first;
  try {
    if (opts.still !== undefined) {
      // one or more instants (--still 6.2,12.5,30): one stage for all of them; --out names a single still's file
      const ts = String(opts.still).split(',').filter(Boolean);
      await fs.mkdir(P.OUT, { recursive: true });
      for (const s of ts) {
        await first.page.evaluate((f) => window.seek(f), Math.round(Number(s) * fps));
        const file = opts.out && ts.length === 1 ? opts.out : `${P.OUT}/still${P.sfx}-${s}.png`;
        await fs.mkdir(path.dirname(file), { recursive: true });
        await first.page.screenshot({ path: file });
        console.log(file);
      }
      return;
    }
    const out = opts.out || (scale < 1 ? P.preview : P.video);
    const from = Math.round(Number(opts.from || 0) * fps);
    const to = Math.min(frames, Math.round(Number(opts.to ?? duration) * fps));
    const jobs = Math.max(1, Math.min(Number(opts.jobs || Math.min(8, Math.max(1, Math.floor(os.cpus().length / 3)))), Math.ceil((to - from) / fps)));
    console.log(`${duration.toFixed(1)} s, frames ${from}..${to} -> ${out} (${jobs} job${jobs > 1 ? 's' : ''})`);
    let audio = null;
    try { await fs.access(P.soundtrack); audio = P.soundtrack; } catch { audio = typeof board.music === 'string' ? board.music : board.music?.file || null; }
    const bare = audio && audio !== P.soundtrack;
    const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', String(board.video.crf ?? 18), '-pix_fmt', 'yuv420p'];
    const ffmpeg = (args, stdin = 'ignore') => spawn('ffmpeg', args, { stdio: [stdin, 'inherit', 'inherit'] });
    const exit = (p) => new Promise((resolve, reject) => p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}`)))));

    let done = 0;
    const t0 = Date.now();
    // progress: on a terminal every second of video on one line; otherwise (a log, an agent) about every 10%
    const every = process.stdout.isTTY ? fps : Math.max(fps, Math.ceil((to - from) / 10));
    const tick = () => { if (++done % every === 0) process.stdout.write(`${process.stdout.isTTY ? '\r' : ''}  ${done}/${to - from} (${((Date.now() - t0) / 1000).toFixed(0)} s)${process.stdout.isTTY ? '' : '\n'}`); };
    const tmp = path.join(path.dirname(out), `parts-${path.basename(out, '.mp4')}`);
    await fs.rm(tmp, { recursive: true, force: true });
    await fs.mkdir(tmp, { recursive: true });
    const stages = [first, ...await Promise.all(Array.from({ length: jobs - 1 }, openStage))];
    const size = Math.ceil((to - from) / jobs);
    const parts = stages.map((st, k) => ({ st, a: from + k * size, b: Math.min(to, from + (k + 1) * size), file: path.join(tmp, `part-${String(k).padStart(2, '0')}.mp4`) }))
      .filter((p) => p.a < p.b);
    await Promise.all(parts.map(async ({ st, a, b, file }) => {
      const enc = ffmpeg(['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', ...x264, file], 'pipe');
      const closed = exit(enc);
      for (let f = a; f < b; f++) {
        await st.page.evaluate((i) => window.seek(i), f);
        const buf = await st.page.screenshot({ type: 'jpeg', quality: 95 });
        if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once('drain', r));
        tick();
      }
      enc.stdin.end();
      await closed;
    }));
    for (const st of stages.slice(1)) await st.browser.close();

    // Join the parts (same encoder settings, each starts on a keyframe) and add the sound.
    const list = path.join(tmp, 'list.txt');
    await fs.writeFile(list, parts.map((p) => `file '${path.resolve(p.file)}'`).join('\n') + '\n');
    const ff = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list];
    if (audio) ff.push('-ss', String(from / fps), '-i', audio);
    ff.push('-map', '0:v', '-c:v', 'copy', '-movflags', '+faststart');
    if (audio) {
      ff.push('-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-t', String((to - from) / fps));
      if (bare) ff.push('-af', `afade=t=out:st=${Math.max(0, (to - from) / fps - 1.5)}:d=1.5`);
    }
    ff.push(out);
    await exit(ffmpeg(ff));
    await fs.rm(tmp, { recursive: true, force: true });
    process.stdout.write(`\r  ${to - from}/${to - from} done in ${((Date.now() - t0) / 1000).toFixed(0)} s${audio ? '' : ' (no sound: run promo voice)'}\n`);
    if (opts.final) {
      if (scale !== 1 || from !== 0 || to !== frames) console.error('--final needs the whole video at full size: not copied');
      else {
        const fin = P.final(today());
        await fs.mkdir(path.dirname(fin), { recursive: true });
        await fs.copyFile(out, fin);
        console.log(fin);
        console.log(await sheet(fin));
        console.log(await web(fin));
      }
    }
  } finally {
    await first.browser.close();
    await server.close();
  }
}
