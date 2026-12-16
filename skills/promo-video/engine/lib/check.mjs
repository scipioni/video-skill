// promo check [storyboard.json]
//
// The storyboard against what exists: shots defined and captured, marks named by camera keys, spotlights and `time`,
// shot times past a shot's end, overlays and transitions that do not fit their clip, voice lines longer than their slot
// (measured by promo voice when it has run, else estimated at voice.chars_per_s, default 14), music file. Errors exit 1.
import fs from 'node:fs/promises';
import { loadBoard, parseArgs, readShot, timeline, usedShots } from './board.mjs';

const KINDS = ['scene', 'blank', 'app', 'full', 'stack', 'split', 'outro'];
const OVERLAYS = ['title', 'lower', 'chips', 'big', 'caption', 'counters', 'badge'];
const TRANSITIONS = ['cut', 'fade', 'zoomblur', 'rise', 'flash', 'blur', 'scan', 'slide', 'wipe'];

export async function main(argv) {
  const { pos } = parseArgs(argv);
  const { board, P } = await loadBoard(pos[0]);
  const errors = [];
  const warns = [];
  const { clips, total } = timeline(board);
  const shotDefs = Object.fromEntries(board.shots.map((s) => [s.id, s]));
  const shots = {};
  for (const id of usedShots(board)) {
    if (!shotDefs[id]) { errors.push(`shot "${id}" is used by the timeline but not defined in shots`); continue; }
    try { shots[id] = await readShot(P, id, board); } catch { warns.push(`shot "${id}" not captured yet (promo capture --only ${id})`); }
  }
  for (const s of board.shots) if (!usedShots(board).includes(s.id)) warns.push(`shot "${s.id}" is defined but no clip uses it`);
  const scenesJs = await fs.readFile('scenes.js', 'utf8').catch(() => '');
  let lines = null;
  try { lines = JSON.parse(await fs.readFile(P.lines, 'utf8')); } catch { /* no voice yet */ }
  const cps = board.voice?.chars_per_s ?? 14;

  const markNames = (id) => new Set((shots[id]?.marks || []).map((m) => m.name).filter(Boolean));
  for (const c of clips) {
    const where = `clip ${c.idx} (${c.kind || 'full'}${c.shot ? ' ' + c.shot : ''}${c.scene ? ' ' + c.scene : ''}, ${c.start.toFixed(1)}-${c.end.toFixed(1)} s)`;
    const kind = c.kind || (c.shot ? 'full' : null);
    if (!KINDS.includes(kind)) errors.push(`${where}: unknown kind "${c.kind}" (${KINDS.join(', ')})`);
    if (!(c.dur > 0)) errors.push(`${where}: dur missing`);
    if (kind === 'scene' && scenesJs && !new RegExp(`\\b${c.scene}\\s*[(:]`).test(scenesJs)) errors.push(`${where}: scene "${c.scene}" not found in scenes.js`);
    if (kind === 'scene' && !scenesJs) errors.push(`${where}: scene clips need a scenes.js`);
    if (c.transition) {
      if (!TRANSITIONS.includes(c.transition.kind)) errors.push(`${where}: unknown transition "${c.transition.kind}"`);
      if (c.transition.dur >= c.dur) errors.push(`${where}: transition as long as the clip`);
    }
    for (const o of c.overlays || []) {
      if (!OVERLAYS.includes(o.kind) && !new RegExp(`\\b${o.kind}\\s*[(:]`).test(scenesJs)) errors.push(`${where}: unknown overlay "${o.kind}"`);
      if (o.at + o.dur > c.dur + 0.01) warns.push(`${where}: overlay "${o.kind}" ends at ${(o.at + o.dur).toFixed(2)} s, after the clip (${c.dur} s)`);
    }
    const ids = [c.shot, ...(c.sides || []).map((s) => s.shot)].filter(Boolean);
    for (const id of ids) {
      const sh = shots[id];
      if (!sh) continue;
      const names = markNames(id);
      for (const k of c.camera || []) if (k.mark && !names.has(k.mark)) errors.push(`${where}: camera mark "${k.mark}" not in shot ${id} (${[...names].join(', ') || 'no named marks'})`);
      for (const s of c.spots || []) if (s.mark && !names.has(s.mark)) errors.push(`${where}: spot mark "${s.mark}" not in shot ${id}`);
      for (const [, st] of c.time || []) {
        if (typeof st === 'string') {
          const m = st.match(/^([\w-]+?)([+-][\d.]+)?$/);
          if (!m || !names.has(m[1])) errors.push(`${where}: time "${st}" names no mark of shot ${id}`);
        } else if (st > sh.duration + 0.05) warns.push(`${where}: time goes to ${st} s, past the end of shot ${id} (${sh.duration.toFixed(1)} s): it holds the last frame`);
      }
      if (!c.time && !c.sides && (c.from || 0) + c.dur > sh.duration + 0.05) warns.push(`${where}: the clip is longer than what is left of shot ${id} (${sh.duration.toFixed(1)} s): it holds the last frame`);
    }
  }
  // Voice: measured (lines.json) or estimated.
  const say = clips.flatMap((c) => (c.say || []).map((s) => ({ at: c.start + s.at, text: String(s.text), clip: c.idx }))).sort((a, b) => a.at - b.at);
  say.forEach((l, i) => {
    const limit = i + 1 < say.length ? say[i + 1].at : total;
    const measured = lines?.find((m) => m.text === l.text && Math.abs(m.at - l.at) < 0.01);
    if (measured) { if (measured.overrun > 0) errors.push(`line at ${l.at.toFixed(1)} s overruns by ${measured.overrun.toFixed(2)} s: "${l.text}"`); return; }
    const est = l.text.length / cps / (board.voice?.max_tempo ?? 1.15);
    if (l.at + est > limit) warns.push(`line at ${l.at.toFixed(1)} s probably too long (~${est.toFixed(1)} s for ${(limit - l.at).toFixed(1)} s): "${l.text.slice(0, 60)}…"`);
  });
  if (lines && lines.length !== say.length) warns.push('the voice is older than the storyboard: promo voice');
  const mfile = typeof board.music === 'string' ? board.music : board.music?.file;
  if (mfile) await fs.access(mfile).catch(() => errors.push(`music file ${mfile} not found`));

  console.log(`${board.title || board.brand.name || 'storyboard'}: ${total.toFixed(1)} s, ${clips.length} clips, ${say.length} voice lines, ${Object.keys(shots).length}/${usedShots(board).length} shots captured`);
  for (const w of warns) console.log(`  warning: ${w}`);
  for (const e of errors) console.log(`  ERROR:   ${e}`);
  if (!warns.length && !errors.length) console.log('  ok');
  if (errors.length) process.exitCode = 1;
}
