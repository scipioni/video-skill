// promo web <video.mp4> [--out f.mp4] [--size 1080] [--crf 21]
//
// The version of a master for the web: one MP4 (H.264 High 4.1, yuv420p, AAC, faststart) with the short side at
// --size (1080: 1920x1080 for a landscape video, 1080x1920 for a vertical one), next to the master as <name>-web.mp4.
// H.264 rather than WebM: it plays everywhere, iPhone included, and starts while it downloads. The bitrate is capped
// (8 Mbit/s) so that it streams on a phone; schema scenes and screen captures stay sharp at crf 21.
// render --final calls it on the final video.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { parseArgs } from './board.mjs';

export async function web(src, { out, size = 1080, crf = 21 } = {}) {
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,r_frame_rate', '-of', 'json', src]).toString()).streams[0];
  const [n, d] = info.r_frame_rate.split('/').map(Number);
  const fps = Math.round(n / (d || 1)) || 30;
  const portrait = info.height > info.width;
  const scale = portrait ? `${size}:-2` : `-2:${size}`;
  const dest = out || src.replace(/\.mp4$/, '') + '-web.mp4';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src,
    '-vf', `scale=${scale}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-maxrate', '8M', '-bufsize', '16M',
    '-profile:v', 'high', '-level:v', '4.1', '-g', String(fps * 2),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', dest], { stdio: 'inherit' });
  const mb = (await fs.stat(dest)).size / 1e6;
  return `${dest} (${mb.toFixed(1)} MB)`;
}

export async function main(argv) {
  const { pos, opts } = parseArgs(argv);
  if (!pos[0]) throw new Error('usage: promo web <video.mp4> [--out f.mp4] [--size 1080] [--crf 21]');
  console.log(await web(pos[0], { out: opts.out, size: Number(opts.size) || 1080, crf: Number(opts.crf) || 21 }));
}
