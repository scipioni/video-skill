// Un TTS finto compatibile OpenAI (/v1/audio/speech) su 127.0.0.1:8765: un tono lungo quanto il testo
// (16 caratteri al secondo). Per provare promo voice senza chiavi e senza spendere.
import http from 'node:http';
import { execFileSync } from 'node:child_process';
http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const { input } = JSON.parse(b);
    const dur = Math.max(0.6, input.length / 16).toFixed(2);
    const mp3 = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-f', 'lavfi', '-i', 'sine=f=330:d=' + dur, '-filter_complex', '[0]atrim=0:0.3[s];[s][1][0]concat=n=3:v=0:a=1,atrim=0:' + (Number(dur) + 0.6), '-f', 'mp3', '-']);
    res.writeHead(200, { 'Content-Type': 'audio/mpeg' }); res.end(mp3);
  });
}).listen(8765, '127.0.0.1');
