# scenes.js e hooks.mjs

Le due parti di codice di un progetto. Il motore non va copiato nel progetto: ciò che serve a più progetti si
aggiunge al motore (`/lab/video-skill`).

## scenes.js (nel browser, dentro il compositore)

```js
export const scenes = {
  nome(clip, kit) { /* ... */ return { el, tl, update }; },
};
export const overlays = {
  nome(o, item, kit) { /* ... */ return { el, tl, update }; },
};
export const css = `.mia-classe { ... }`;
```

- `el`: il DOM della scena, costruito una volta. `tl`: una timeline GSAP **in pausa**; il compositore la porta al
  tempo locale della clip a ogni fotogramma (`tl.seek(lt)`). `update(lt)`: per ciò che una timeline non fa (punti
  che scorrono su un filo, numeri che contano).
- `ready` (facoltativo): una Promise che il compositore aspetta prima di ogni fotogramma della scena: immagini
  (`Promise.all(imgs.map((i) => i.decode()))`) o dati caricati dalla cartella del progetto
  (`new URL('file.json', import.meta.url)`: le scene stanno in `/project/`).
- Niente `Date.now()`, `requestAnimationFrame`, `setTimeout`, stato tenuto fra un fotogramma e l'altro: ogni
  fotogramma deve potersi disegnare da solo (il render divide il video fra più browser).
- Coordinate sul palco 1920x1080 (1080x1920 in verticale: `kit.W`, `kit.H`).
- Uscita: chiudi la scena da sola negli ultimi 0.5 s (`tl.to(el, {opacity: 0, ...}, clip.dur - 0.5)`) quando la
  transizione dopo non basta.

`kit`: `$, gsap, EASE, ease, clamp01, lerp, letters, sample, W, H, dur, node, wire, drawIn, flow, svgEl, logo,
brand, board, shots, frameSrc, lines`.

| Aiuto | Cosa |
|---|---|
| `$(tag, classe, genitore, html)` | un elemento |
| `node(genitore, x, y, w, html, cls)` | un riquadro di vetro (classi `hot`, `ghost`; dentro `.ico`, `small`) |
| `svgEl(genitore)` | un SVG a tutto palco per i fili |
| `wire(svg, d, {color, width, dash})` | un filo (path SVG) |
| `drawIn(tl, path, at, dur)` | il filo che si disegna |
| `flow(svg, path, {n, speed, color, r, from})` | punti che scorrono sul filo: restituisce `update(lt)` |
| `letters(testo)` | un `<span>` per lettera, per animarle |
| `frameSrc(shotId, t)` | l'URL del fotogramma di una ripresa al tempo t (una ripresa dentro una scena) |
| `lines` | le righe della voce con i tempi veri (dopo `promo voice`) |
| `logo` | l'SVG del logo del brand |

Classi già pronte: `.scene`, `.node`, `.heading` (con `.acc` in gradiente), `.bubble` (`.me`), `.stamp`, `svg.wires`.
Colori: `var(--accent)`, `--accent2`, `--accent3`, `--ink`, `--bg`, `--ok`, `--warn`; font `var(--font-display)`,
`var(--font-text)`.

Esempio (da kamelia, ridotto): l'agente progetta, il runner esegue.

```js
export const scenes = {
  flow(c, { $, gsap, node, svgEl, wire, drawIn }) {
    const el = $('div', 'scene');
    $('div', 'heading', el, 'L\'agente <span class="acc">progetta</span>, il runner <span class="acc">esegue</span>');
    const svg = svgEl(el);
    const ag = node(el, 470, 330, 250, '<span class="ico">✦</span>Agente IA<small>fa domande, progetta</small>');
    const run = node(el, 1460, 470, 360, '<span class="ico">⚙</span>Runner<small>deterministico</small>', 'hot');
    const w = wire(svg, 'M720 410 C 1100 410, 1100 540, 1460 540');
    const tl = gsap.timeline({ paused: true });
    tl.from(el.querySelector('.heading'), { y: -30, opacity: 0, duration: 0.8, ease: 'expo.out' }, 0);
    tl.from(ag, { scale: 0.6, opacity: 0, duration: 0.6, ease: 'back.out(2)' }, 0.6);
    drawIn(tl, w, 1.4, 0.8);
    tl.from(run, { scale: 0.6, opacity: 0, duration: 0.6, ease: 'back.out(2)' }, 2.2);
    tl.to(el, { opacity: 0, duration: 0.5 }, c.dur - 0.5);
    return { el, tl };
  },
};
```

## hooks.mjs (in node, durante le riprese)

Tutte le esportazioni sono facoltative.

| Export | Quando |
|---|---|
| `signIn(context, board, person)` | prima di ogni ripresa con `person` e di `still --as` |
| `prepare(context, board, shot)` | su ogni contesto: init script, `context.route` per cambiare risposte, storage |
| `actions = { nome(page, azione, api) }` | azioni del progetto negli `shots` |
| `data(board)` | valori per i `{segnaposto}` |
| `open(page, shot, api)`, `frame(page, shot, t, api)`, `ready(page, shot, t, api)` | riprese `frames` |

`api` delle azioni: `{page, board, shot, note(segno), now(), locate(target), box(locator), wait(ms), log()}`.
`note({kind: 'mark', name, box})` registra un segno al tempo corrente; `kind: 'click'|'hover'` (con `box` e
`travel` in secondi) muove il cursore disegnato, `kind: 'press'` fa l'onda del clic.
`api` delle riprese a fotogrammi: `{page, board, shot, sample, EASE, locate, box, wait, log}`.

Accesso tramite il modulo della UI (kamelia):

```js
export async function signIn(context, board, person) {
  await context.addInitScript(() => localStorage.setItem('kamelia.guida.no-proporre', '1'));
  const page = await context.newPage();
  await page.goto(`${board.site}/accesso`);
  await page.fill('input[name=persona]', person);
  await page.fill('input[name=password]', board.passwords?.[person] ?? person);
  await Promise.all([page.waitForURL(/\/app\//), page.locator('input[name=password]').press('Enter')]);
  await page.close();
}
```

Accesso con un token firmato per la demo (sofia: il segreto è usa e getta, della sola istanza demo):

```js
import crypto from 'node:crypto';
export async function signIn(context, board, person) {
  const p = board.people[person];
  const payload = Buffer.from(JSON.stringify({ c: p.contact, e: Math.floor(Date.now() / 1000) + 86400 })).toString('base64url');
  const token = `${payload}.${crypto.createHmac('sha256', board.secret).update(payload).digest('base64url')}`;
  await context.addInitScript((t) => localStorage.setItem('token', t), token);
}
```

Un dialogo con un agente (kamelia): risponde a ogni domanda finché compare il testo finale, segnando
`question<n>`, `answer<n>`, `sent<n>`.

```js
export const actions = {
  async dialog(page, a, api) {
    const deadline = Date.now() + (a.timeout ?? 900000);
    let n = 0;
    while (Date.now() < deadline) {
      if (a.until && await page.getByText(a.until, { exact: false }).count()) break;
      const ask = page.getByPlaceholder('La tua risposta', { exact: false }).first();
      if (await ask.isVisible().catch(() => false)) {
        await api.wait(a.read ?? 2500);                       // la domanda si legge prima
        const question = (await ask.locator('xpath=ancestor::section[1]').textContent().catch(() => '')) || '';
        const hit = a.dialog.find((x) => typeof x === 'object' && question.toLowerCase().includes(x.when.toLowerCase()));
        const plain = a.dialog.filter((x) => typeof x === 'string');
        const text = hit ? hit.text : plain[Math.min(n, plain.length - 1)];
        api.note({ kind: 'mark', name: `question${n}`, box: await api.box(ask.locator('xpath=ancestor::*[3]')) });
        api.note({ kind: 'click', name: `answer${n}`, box: await api.box(ask), travel: 0.6 });
        await api.wait(600);
        await ask.click();
        await page.keyboard.type(text, { delay: 1000 / (a.cps ?? 20) });
        const send = page.getByRole('button', { name: 'Rispondi' }).first();
        api.note({ kind: 'press', name: `sent${n}`, box: await api.box(send) });
        await send.click();
        n++;
        await api.wait(3000);
      }
      await api.wait(1000);
    }
    if (a.until && !(await page.getByText(a.until, { exact: false }).count())) throw new Error(`no "${a.until}" in time`);
    api.note({ kind: 'mark', name: a.name || 'done' });
  },
};
```

Nello storyboard: `{"dialog": ["Nessuna esclusione.", {"when": "casi di controllo", "text": "Nessuno per ora."}], "until": "Conclusa", "name": "done"}`.

Una ripresa a fotogrammi di un viewer 3D (smalleye, ridotto): la camera dalle chiavi della ripresa.

```js
export async function open(page, shot) {
  await page.waitForFunction(() => window.S?.ready, null, { timeout: 60000 });
  await page.evaluate(() => { window.S.autopan = false; window.S.inertia = false; });
}
export async function frame(page, shot, t, api) {
  const v = api.sample(shot.keys, t);                    // {pan, tilt, fov, h}
  await page.evaluate((v) => window.setEye(v), v);
}
export async function ready(page) {
  await page.waitForFunction(() => window.S.tilesLoaded && !window.S.drawing);
}
```
