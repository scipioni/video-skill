// promo sheet <video.mp4> [--every 3] [--cols 6] [--width 480]
//
// A contact sheet: one frame every N seconds, in a grid, <video>-provini.jpg. The quickest way to look at a whole
// video (Claude reads it as an image): order of the scenes, empty frames, titles cut off, a shot that froze.
import { execFileSync } from 'node:child_process';
import { parseArgs, probe } from './board.mjs';

export async function sheet(video, { every = 3, cols = 6, width = 480 } = {}) {
  const rows = Math.max(1, Math.ceil(probe(video) / every / cols));
  const out = video.replace(/\.mp4$/, '-provini.jpg');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vf', `fps=1/${every},scale=${width}:-1,tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '3', out]);
  return out;
}

export async function main(argv) {
  const { pos, opts } = parseArgs(argv);
  if (!pos[0]) throw new Error('usage: promo sheet <video.mp4> [--every 3] [--cols 6] [--width 480]');
  console.log(await sheet(pos[0], { every: Number(opts.every || 3), cols: Number(opts.cols || 6), width: Number(opts.width || 480) }));
}
