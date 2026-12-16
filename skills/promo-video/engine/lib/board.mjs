// The storyboard and the project around it: paths, hooks, placeholders, the timeline's clip starts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Command line: positional arguments, --name value, and boolean --flags (listed in `bools`).
export function parseArgs(argv, bools = []) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (bools.includes(k)) opts[k] = true;
      else opts[k] = argv[++i];
    } else pos.push(a);
  }
  return { pos, opts };
}

// Loads the storyboard and moves into its folder: every relative path (out/, music/, hooks.mjs) is the project's.
export async function loadBoard(file = 'storyboard.json') {
  const abs = path.resolve(file);
  const board = JSON.parse(await fs.readFile(abs, 'utf8'));
  process.chdir(path.dirname(abs));
  board.video = { width: 1920, height: 1080, fps: 30, crf: 18, ...(board.video || {}) };
  board.brand = { name: '', ...(board.brand || {}) };
  board.timeline = board.timeline || [];
  board.shots = board.shots || [];
  const P = paths(board);
  const hooks = await loadHooks();
  // {placeholders} in every text: the storyboard's `data`, the brand, and what hooks.data() computes (e.g. counts
  // read from the project, never typed by hand).
  const data = { brand: board.brand, ...(board.data || {}), ...(hooks.data ? await hooks.data(board) : {}) };
  board.timeline = fillDeep(board.timeline, data);
  return { board, hooks, data, P, file: abs };
}

export function paths(board) {
  const OUT = board.out || 'out';
  const sfx = board.name ? `-${board.name}` : '';
  return {
    OUT,
    sfx,
    shots: board.shots_dir || 'out/shots',
    voice: 'out/voice',
    soundtrack: `${OUT}/soundtrack${sfx}.wav`,
    lines: `${OUT}/lines${sfx}.json`,
    video: `${OUT}/promo${sfx}.mp4`,
    preview: `${OUT}/preview${sfx}.mp4`,
    final: (date) => `final/promo${sfx}-${date}.mp4`,
  };
}

export async function loadHooks() {
  try {
    await fs.access('hooks.mjs');
  } catch { return {}; }
  return import(pathToFileURL(path.resolve('hooks.mjs')).href);
}

export function fill(text, data) {
  return String(text).replace(/\{([\w.]+)\}/g, (m, k) => {
    const v = k.split('.').reduce((o, p) => (o == null ? o : o[p]), data);
    return v == null ? m : String(v);
  });
}
function fillDeep(x, data) {
  if (typeof x === 'string') return fill(x, data);
  if (Array.isArray(x)) return x.map((v) => fillDeep(v, data));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fillDeep(v, data)]));
  return x;
}

// Clip starts exactly as compose.js computes them: a transition overlaps the previous clip by its duration.
export function timeline(board) {
  const clips = [];
  let t = 0;
  board.timeline.forEach((c, i) => {
    const start = i === 0 ? 0 : t - (c.transition ? c.transition.dur : 0);
    clips.push({ ...c, idx: i, start, end: start + c.dur });
    t = start + c.dur;
  });
  return { clips, total: t };
}

export async function readShot(P, id, board) {
  const shot = JSON.parse(await fs.readFile(path.join(P.shots, id, 'shot.json'), 'utf8'));
  // shots of the older per-project pipelines (smalleye, colorme) have no size: they were filmed on a page as wide as
  // the stage, with the video's aspect
  if (!shot.size && board) shot.size = [1920, Math.round((1920 * board.video.height) / board.video.width)];
  shot.marks = shot.marks || [];
  return shot;
}

// The shots the timeline films (app and full clips, the sides of stack and split clips, reveals).
export function usedShots(board) {
  return [...new Set(board.timeline.flatMap((c) => [c.shot, c.reveal?.shot, ...(c.sides || []).map((s) => s.shot)]).filter(Boolean))];
}

// An API key: the environment, else the login shell's environment (fish keeps them there), else a git-ignored .env
// of the project (its checkout, or the main checkout from a worktree), else ~/.config/promo-video/env.
// Never printed or written anywhere.
export async function readKey(name) {
  if (process.env[name]) return process.env[name];
  try {
    const v = execFileSync('fish', ['-c', `echo $${name}`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (v) return v;
  } catch { /* no fish */ }
  const files = [];
  try {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    files.push(path.join(top, '.env'));
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    files.push(path.join(path.dirname(common), '.env'));
  } catch { /* not a checkout */ }
  files.push(path.join(os.homedir(), '.config', 'promo-video', 'env'));
  for (const f of files) {
    try {
      const env = await fs.readFile(f, 'utf8');
      const m = env.match(new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*["']?([^"'\\s#]+)`, 'm'));
      if (m) return m[1];
    } catch { /* not there */ }
  }
  return null;
}

export const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
export const today = () => new Date().toISOString().slice(0, 10);
export const chromePath = (board) => board.chrome || process.env.PROMO_CHROME || '/usr/bin/google-chrome-stable';
