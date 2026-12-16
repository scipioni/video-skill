// promo music [storyboard.json] [--only N]
//
// Music candidates from ElevenLabs Music, as long as the video, one per prompt of the storyboard's `music_prompts`:
// out/music<-name>-<N>.mp3. Listen, then set `music` to the one kept (copy it into music/, out/ is not versioned) and
// run `promo voice`. Instrumental only. Each candidate is cached by its prompt and length (out/music-cache/), so a run
// pays only for new or changed prompts. IT COSTS MONEY: ask before running it. Key: ELEVENLABS_API_KEY.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadBoard, parseArgs, readKey, timeline } from './board.mjs';

export async function main(argv) {
  const { pos, opts } = parseArgs(argv);
  const { board, P } = await loadBoard(pos[0]);
  const prompts = board.music_prompts || [];
  if (!prompts.length) throw new Error('no "music_prompts" in the storyboard');
  const key = await readKey('ELEVENLABS_API_KEY');
  if (!key) throw new Error('ELEVENLABS_API_KEY is not set');
  const lengthMs = Math.round(timeline(board).total * 1000);
  const model = board.music_model || 'music_v1';
  await fs.mkdir('out/music-cache', { recursive: true });
  for (const [i, prompt] of prompts.entries()) {
    if (opts.only && Number(opts.only) !== i + 1) continue;
    const hash = crypto.createHash('sha1').update(JSON.stringify([model, prompt, lengthMs])).digest('hex').slice(0, 16);
    const cached = path.join('out/music-cache', `${hash}.mp3`);
    try { await fs.access(cached); } catch {
      process.stdout.write(`  composing ${i + 1}/${prompts.length} (${(lengthMs / 1000).toFixed(1)} s)... `);
      const res = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, music_length_ms: lengthMs, model_id: model, force_instrumental: true }),
      });
      if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
      await fs.writeFile(cached, Buffer.from(await res.arrayBuffer()));
      console.log('done');
    }
    const out = `out/music${P.sfx}-${i + 1}.mp3`;
    await fs.copyFile(cached, out);
    console.log(`${out}  ${prompt.slice(0, 90)}${prompt.length > 90 ? '…' : ''}`);
  }
}
