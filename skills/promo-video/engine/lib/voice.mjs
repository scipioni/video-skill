// promo voice [storyboard.json] [--try v1,v2 [--text "..."]] [--mux]
//
// Speaks the timeline's `say` lines and mixes the soundtrack: <out>/soundtrack<-name>.wav, as long as the video, the
// voice over the music (ducked while the voice speaks), plus any clip's real recording (`audio`). render takes it.
//
// voice: {provider, model, voice, language, settings, format, instructions, url, key_env, gain_db, max_tempo, music_duck_db}
//   "elevenlabs"  voice = a voice id, model e.g. eleven_multilingual_v2, language "it", settings {stability,
//                 similarity_boost, style, use_speaker_boost, speed}; key ELEVENLABS_API_KEY
//   "openai"      model e.g. gpt-4o-mini-tts, voice e.g. "coral", instructions (tone, pronunciation); key OPENAI_API_KEY
//   "http"        an OpenAI-compatible /v1/audio/speech at `url` (a local TTS), no key unless key_env
// A line may name its own voice and language: say: [{at, text, voice, language}] (a dialogue, a customer and an agent;
// a line in English in an Italian video).
// Each line is synthesized once, cached in out/voice/ by a hash of everything that shapes it: changing a line pays for
// that line only. Silence around the words is trimmed; a line longer than its slot (until the next line or the end)
// is sped up, pitch kept, up to max_tempo (default 1.15), and reported if it still overruns: shorten or move it.
// --try: one line in each of these voices, out/try-<voice>.wav, to choose by ear (default text: the first line).
// --mux: puts the new soundtrack on <out>/promo.mp4 without rendering again (<out>/promo-voice.mp4).
// The key comes from the environment or a git-ignored .env (board.mjs, readKey): never printed, never written.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadBoard, parseArgs, readKey, probe, timeline } from './board.mjs';

export async function main(argv) {
  const { pos, opts } = parseArgs(argv, ['mux']);
  const { board, P } = await loadBoard(pos[0]);
  const V = board.voice;
  if (!V) throw new Error('no "voice" block in the storyboard');
  const provider = V.provider || 'elevenlabs';
  const keyEnv = V.key_env || { elevenlabs: 'ELEVENLABS_API_KEY', openai: 'OPENAI_API_KEY' }[provider];
  const key = keyEnv ? await readKey(keyEnv) : null;
  if (keyEnv && !key) throw new Error(`${keyEnv} is not set (environment, fish, the project's .env or ~/.config/promo-video/env)`);

  const { clips, total } = timeline(board);
  const lines = [];
  const beds = [];
  for (const c of clips) {
    for (const s of c.say || []) lines.push({ at: c.start + s.at, text: String(s.text), voice: s.voice || V.voice, language: s.language || V.language, clip: c.idx });
    // a real recording (a call, a demo's own sound) placed whole: audio: "file" | {file, at, gain_db}
    if (c.audio) { const a = typeof c.audio === 'string' ? { file: c.audio } : c.audio; beds.push({ at: c.start + (a.at ?? 0), file: a.file, gain: a.gain_db ?? 0 }); }
  }
  lines.sort((a, b) => a.at - b.at);

  async function speak(text, voice, language = V.language) {
    const id = crypto.createHash('sha1').update(JSON.stringify([provider, V.model, voice, language, V.settings, V.instructions, V.url, text])).digest('hex').slice(0, 12);
    const file = path.join(P.voice, `${id}.wav`);
    try { await fs.access(file); return file; } catch { /* synthesize */ }
    await fs.mkdir(P.voice, { recursive: true });
    let resp;
    if (provider === 'elevenlabs') {
      resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=${V.format || 'mp3_44100_128'}`, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text, model_id: V.model || 'eleven_multilingual_v2', ...(language ? { language_code: language } : {}),
          ...(V.settings ? { voice_settings: V.settings } : {}) }),
      });
    } else {
      const url = provider === 'openai' ? 'https://api.openai.com' : String(V.url || '').replace(/\/$/, '');
      if (!url) throw new Error('voice.url is needed for the "http" provider');
      resp = await fetch(`${url}/v1/audio/speech`, {
        method: 'POST',
        headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: V.model, voice, input: text, ...(V.instructions ? { instructions: V.instructions } : {}), response_format: 'mp3' }),
      });
    }
    if (!resp.ok) throw new Error(`${provider} TTS ${resp.status}: ${(await resp.text()).slice(0, 300)}`);
    const mp3 = file.replace(/\.wav$/, '.mp3');
    await fs.writeFile(mp3, Buffer.from(await resp.arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-ar', '48000', file]);
    await fs.rm(mp3);
    return file;
  }

  if (opts.try) {
    const text = opts.text || lines[0]?.text || 'Prova della voce.';
    for (const v of opts.try.split(',')) {
      const out = path.join('out', `try-${v.replace(/[^\w-]/g, '_')}.wav`);
      await fs.copyFile(await speak(text, v), out);
      console.log(out);
    }
    return;
  }

  const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,'
    + 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse';
  for (const l of lines) {
    const raw = await speak(l.text, l.voice, l.language);
    l.file = raw.replace(/\.wav$/, '-trim.wav');
    try { await fs.access(l.file); } catch { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', TRIM, l.file]); }
    l.dur = probe(l.file);
  }
  let ok = true;
  for (const [i, l] of lines.entries()) {
    const slot = (i + 1 < lines.length ? lines[i + 1].at : total) - l.at - 0.15;
    const tempo = Math.min(V.max_tempo ?? 1.15, l.dur / slot);
    if (tempo > 1.01) {
      const fast = l.file.replace(/\.wav$/, `-x${tempo.toFixed(3)}.wav`);
      try { await fs.access(fast); } catch { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', l.file, '-af', `atempo=${tempo.toFixed(3)}`, fast]); }
      l.file = fast; l.dur = probe(fast); l.tempo = tempo;
    }
  }
  const report = lines.map((l, i) => {
    const limit = i + 1 < lines.length ? lines[i + 1].at : total;
    const end = l.at + l.dur;
    const over = end > limit + 0.05 ? end - limit : 0;
    if (over) ok = false;
    console.log(`${l.at.toFixed(2).padStart(6)}-${end.toFixed(2).padStart(6)} s  ${l.tempo ? `x${l.tempo.toFixed(2)} ` : '      '}${l.text}${over ? `  <-- overruns by ${over.toFixed(2)} s` : ''}`);
    return { clip: l.clip, at: +l.at.toFixed(3), end: +end.toFixed(3), tempo: l.tempo ? +l.tempo.toFixed(3) : 1, overrun: +over.toFixed(3), text: l.text };
  });
  await fs.mkdir(P.OUT, { recursive: true });
  await fs.writeFile(P.lines, JSON.stringify(report, null, 2));

  // Mix: each line delayed to its time, the recordings as they are, the music (if any) ducked under the voice.
  const inputs = [];
  const parts = [];
  const voiced = [];
  [...lines, ...beds].forEach((l, i) => {
    inputs.push('-i', l.file);
    const ms = Math.round(l.at * 1000);
    parts.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${l.gain ?? 0}dB,adelay=${ms}|${ms}[v${i}]`);
    voiced.push(`[v${i}]`);
  });
  const n = voiced.length;
  let graph = n
    ? `${parts.join(';')};${voiced.join('')}amix=inputs=${n}:normalize=0,volume=${V.gain_db ?? 0}dB,apad,atrim=0:${total}[voice]`
    : `anullsrc=r=48000:cl=stereo,atrim=0:${total}[voice]`;
  if (board.music) {
    const music = fitMusic(board.music, total, P);
    inputs.push('-i', music.file);
    const ms = Math.round(music.delay * 1000);
    const fadeOut = Math.max(0, total - 2);
    graph += `;[voice]asplit[vo][sc];[${n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${music.gain}dB,afade=t=in:st=0:d=${music.fadeIn}:curve=${music.fadeCurve},adelay=${ms}|${ms},apad,atrim=0:${total}`
      + (music.fadeOut ? `,afade=t=out:st=${fadeOut}:d=2` : '') + '[mus]'
      + `;[mus][sc]sidechaincompress=threshold=0.03:ratio=${Math.max(2, Math.round(-(V.music_duck_db ?? -14) / 2))}:attack=20:release=400[duck]`
      + ';[vo][duck]amix=inputs=2:normalize=0,alimiter=limit=0.95[out]';
  } else graph += ';[voice]alimiter=limit=0.95[out]';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', graph, '-map', '[out]', '-ar', '48000', P.soundtrack]);
  console.log(`${P.soundtrack} (${total.toFixed(1)} s)${ok ? '' : ' — some lines overrun, see above'}`);

  if (opts.mux) {
    const out = P.video.replace(/\.mp4$/, '-voice.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', P.video, '-i', P.soundtrack, '-map', '0:v', '-map', '1:a',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
    console.log(out);
  }
}

// music: "file" (from the start, faded out with the video) or {file, parts: [[from, to], ...], crossfade, gain_db,
// start, fade_in, fade_curve}.
// With parts, the pieces are joined in order with short crossfades (cut them on bar lines: a crossfade off the beat
// is heard) and the result is placed so that it ends with the video: the track's own ending lands on the outro.
function fitMusic(m, total, P) {
  const conf = typeof m === 'string' ? { file: m } : m;
  // fade_in: seconds for the music to rise from silence (an opening where only the music grows); fade_curve: ffmpeg
  // afade curve ("tri" linear, "qua"/"cub" slower at first, "exp")
  const fade = { fadeIn: conf.fade_in ?? 0.6, fadeCurve: conf.fade_curve ?? 'tri' };
  if (!conf.parts) return { file: conf.file, gain: conf.gain_db ?? -10, delay: conf.start ?? 0, fadeOut: true, ...fade };
  const xf = conf.crossfade ?? 0.12;
  const ins = conf.parts.flatMap(() => ['-i', conf.file]);
  let g = conf.parts.map(([a, b], i) => `[${i}:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo[p${i}]`).join(';');
  let cur = 'p0';
  for (let i = 1; i < conf.parts.length; i++) { g += `;[${cur}][p${i}]acrossfade=d=${xf}:c1=tri:c2=tri[j${i}]`; cur = `j${i}`; }
  g += `;[${cur}]anull[m]`;
  const out = `${P.OUT}/music${P.sfx}.wav`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...ins, '-filter_complex', g, '-map', '[m]', out]);
  const length = probe(out);
  const delay = Math.max(0, total - length);
  console.log(`${out}: ${conf.parts.map(([a, b]) => `${a}-${b}`).join(' + ')} = ${length.toFixed(2)} s, from ${delay.toFixed(2)} s`);
  return { file: out, gain: conf.gain_db ?? -10, delay, fadeOut: length > total, ...fade };
}
