# storyboard.json

Tutto ciò che il video mostra e dice. I percorsi sono relativi alla cartella dello storyboard (`promo/`).
I testi accettano `{segnaposto}`: `{brand.name}`, `{brand.url}`, le chiavi di `data` e ciò che restituisce
`hooks.data()` (conteggi letti dal progetto, mai scritti a mano).

## Chiavi generali

| Chiave | Default | Cosa |
|---|---|---|
| `title` | | nome dello storyboard (solo per `check`) |
| `name` | | un altro taglio: `out/soundtrack-<name>.wav`, `out/promo-<name>.mp4`, `final/promo-<name>-<data>.mp4` |
| `site` | | l'app: `http://127.0.0.1:3000`, oppure una cartella di sito statico o build (`../dist`), aperta come `file://` |
| `chrome` | `/usr/bin/google-chrome-stable` | Chrome da usare (anche `PROMO_CHROME`) |
| `brand` | | `{name, domain, url, accent, accent2, accent3, bg, ink, ok, warn, logo, font_display, font_text, fonts}` |
| `video` | 1920x1080, 30 fps, crf 18 | `{width, height, fps, crf, stage_width}`; 2560x1440 per il finale nitido; 1080x1920 per il verticale |
| `capture` | | `{viewport, scale, fps, locale, timezone, dark, hide, hide_text, local_storage, spellcheck, gpu, chrome_args, frames_viewport}` |
| `look` | | `{background: "blobs" \| "none" \| colore CSS, grain: 0.05, vignette: true, leak: false}` |
| `voice` | | vedi «Voce» |
| `music` | | vedi «Musica» |
| `music_prompts`, `music_model` | | per `promo music` |
| `shots` | | le riprese |
| `timeline` | | le clip, in ordine |
| `data` | | valori per i segnaposto |
| `out`, `shots_dir` | `out`, `out/shots` | dove vanno colonna sonora e video, dove le riprese |

`brand.logo`: un SVG in `promo/` (o SVG in linea); compare nel titolo con `logo: true` e nella chiusura.
`brand.domain`: l'indirizzo nella barra della finestra (`app`); default l'host di `site`.
`brand.fonts`: `[{family, src, weight}]` con `src` in `promo/`; poi `font_display`/`font_text` col nome.

`capture.hide`: selettori CSS nascosti durante le riprese. `capture.hide_text`: elementi il cui testo comincia così
(«Modalità locale semplice», «auth disattivata»). `capture.local_storage`: `{chiave: valore}` scritti prima che la
pagina parta (guide di benvenuto già viste, preferenze).

## Riprese (`shots[]`)

Comuni: `id`, `mode` (`"screencast"` default, o `"frames"`), `path` (default `/`), `person` (passata a
`hooks.signIn`), `viewport` [w, h] in pixel CSS, `scale`, `mobile` (telefono emulato, touch), `dark`,
`hide`, `hide_text`, `local_storage`, `setup[]` (azioni prima di registrare), `keys[]` (chiavi per gli hook).

### screencast: l'app in tempo reale

Per app con un backend: si usa come una persona, le attese durano quanto durano, il montaggio le accelera con
`time`. Altre chiavi: `actions[]`, `fps`, `warmup_ms` (1500), `tail` (s filmati dopo l'ultima azione, 1.5).
Default `viewport` 1600x900 e `scale` 2 (nitido anche zoomato a 1.5x in 2560x1440).

Azioni, in ordine (ognuna può avere `name`: diventa un segno per `camera`, `spots`, `time`):

| Azione | Cosa |
|---|---|
| `{wait: ms}` | pausa |
| `{goto: "/percorso"}` | naviga |
| `{follow: <target>}` | apre l'href di un link (quelli che aprono una scheda nuova) |
| `{waitFor: <target>, timeout, state}` | aspetta che sia visibile (`state: "hidden"`: che sparisca) |
| `{click\|tap: <target>, travel, position}` | il cursore disegnato ci va in `travel` ms (650), poi clic vero; `[fx, fy]` è un punto di `canvas` (o del viewport), anche nel `setup` |
| `{hover: <target>, travel}` | il cursore ci va, il mouse vero anche |
| `{type: "testo", into, cps}` | scrive un carattere alla volta (14 al secondo) |
| `{fill: "testo", into}` | riempie un campo di colpo |
| `{press: "Enter"}` | un tasto |
| `{select: <target>, label \| value}` | sceglie un'opzione |
| `{scroll: <target>, block, settle}` | porta un elemento in vista, morbido |
| `{wheel: dy}` | scorre la pagina di dy pixel, morbido |
| `{mark: "nome", box: <target>}` | un segno: tempo (e riquadro) |
| `{cursor: "hide" \| "show"}` | il cursore disegnato sparisce (la pagina è passata a tutto schermo) o torna |
| `{ifVisible: <target>}` | clic solo se c'è (banner dei cookie) |
| `{css: "..."}`, `{eval: "js"}` | stile o codice nella pagina |
| `{<nome>: ...}` | azione del progetto, `hooks.actions[nome]` |

Target: `"selettore CSS"`, `{css, nth}`, `{text, exact, re, nth}`, `{role, name, exact, re}`, `{label}`,
`{placeholder}`, `{testid}`; tutti con `within` (selettore del contenitore).

### frames: un fotogramma alla volta

Per viewer, canvas, WebGL, animazioni: il tempo del video è quello dei fotogrammi, la ripresa è identica ogni volta.
Chiavi: `duration` (s), `actions[]` con `t` (secondi della ripresa), `clip` (target o [x, y, w, h]: si filma solo
quello), `canvas` (target di cui `[fx, fy]` sono frazioni), `animations` (`"frame"` default: animazioni CSS ferme al
tempo del fotogramma; `"live"`), `settle_ms`. Default `viewport` 1920 x l'aspetto del video, `scale` = larghezza
del video / larghezza del viewport (fotogrammi già alla misura d'uscita).

Azioni a tempo: tutte quelle dello screencast, più `{t, click|tap: <target> | [fx, fy], move}` (il cursore parte
`move` s prima, 0.7), `{t, hover}`, `{t, type, into, cps}` (scritto nei fotogrammi seguenti, 10 c/s),
`{t, range: <target>, from, to, dur}` (uno slider), `{t, wheel: dy, dur}`, `{t, cursor: "hide"}`, e `settle` (ms reali
dopo l'azione, 300). `follow_mouse: true`: il mouse vero segue il cursore disegnato fotogramma per fotogramma (per gli
effetti al passaggio del mouse, come l'etichetta della zona sotto il dito).
Lo stato proprio dell'app (camera 3D, mappa) si guida con `hooks.open/frame/ready` e `api.sample(shot.keys, t)`.

## Timeline (`timeline[]`)

Ogni clip: `kind`, `dur` (s), `transition` `{kind, dur}` (si sovrappone alla clip prima), `say[]`
`{at, text, voice}` (`at` dall'inizio della clip), `overlays[]`, `audio` (una registrazione vera:
`"file"` o `{file, at, gain_db}`).

| kind | Chiavi | Cosa |
|---|---|---|
| `scene` | `scene` | una scena a schema di `scenes.js` |
| `blank` | | solo lo sfondo, per titoli e testi grandi (default senza `shot`) |
| `app` | `shot, url, time, from, camera, spots, enter3d, scale, offset, cursor, ff` | la ripresa in una finestra del browser |
| `full` | `shot, time, from, camera, spots, fx.kenburns, reveal, fit, cursor, ff` | la ripresa a tutto schermo (default con `shot`) |
| `stack` | `crop [x,y,w,h], sides[], width, gap, time, stagger, offsetY, left` | righe: persona a sinistra, ritaglio della sua ripresa (`left`: bordo sinistro del ritaglio in px dello stage; default allineato a destra con 80 px di margine) |
| `split` | `sides[2], time` | due riprese affiancate in finestre |
| `outro` | `text, sub, tag, credits, logo, url` | la chiusura, sopra l'ultima clip sfocata |

`sides[]`: `{shot, who, role, note, initials, color}`.

- `time`: `[[tClip, tRipresa], ...]` lineare a tratti; `tRipresa` può essere un segno: `"answer-0.6"`, `"add+4"`.
  Default: dalla ripresa `from` (0) a velocità 1. Dove la pendenza supera 1.5 compare il badge «▶▶ ×N» (`ff: false` lo toglie).
- `camera`: `[{at, zoom, x, y | mark, ease}]`: il punto (x, y) della pagina, o il centro del segno, viene portato verso il
  centro mentre lo zoom cresce. `ease`: `inOut` (default), `out`, `in`, `linear`. Zoom 1.3-1.6 per leggere un dettaglio.
- `spots`: `[{at, dur, mark | box, pad}]`: riflettore su un riquadro, il resto scurito.
- `enter3d`: la finestra entra inclinata in prospettiva (la prima ripresa dell'app).
- `fx.kenburns`: `[da, a]`, zoom lento su una ripresa `full`. `reveal`: `{shot, at, dur}`, una seconda ripresa
  rivelata da un anello che si allarga (livelli che compaiono su una foto). `fit: "contain"` per non tagliare.
- `cursor: false`: niente cursore disegnato.

### Transizioni

`cut`, `fade`, `zoomblur` (la più usata fra le scene), `rise` (entrata di una ripresa dell'app), `flash` (prima
del titolo), `blur` (dissolvenza a fuoco; 1.5 s o più è un taglio morbido), `scan` (linea che sale, griglia),
`slide`, `wipe`. Durata tipica 0.5-0.9 s.

### Sovrimpressioni (`overlays[]`)

`{kind, at, dur, ...}` con `at` relativo alla clip.

| kind | Chiavi |
|---|---|
| `title` | `text, sub, logo` |
| `lower` | `kicker, text, sub, right` (sottopancia in vetro) |
| `chips` | `items[] {text, color}`, `top` |
| `big` | `text, accent` (testo cinetico, `accent` in gradiente) |
| `caption` | `kicker, text, sub, right` (didascalia laterale) |
| `counters` | `items[] {value, label}` (contano fino al valore) |
| `badge` | `text, corner` (`top-right`, ...: «IN ARRIVO», «BETA») |
| altri | definiti in `scenes.js` (`export const overlays`) |

## Voce

`voice`: `{provider, model, voice, language, settings, format, instructions, url, key_env, gain_db, max_tempo, music_duck_db, chars_per_s}`.

- `elevenlabs` (default): `voice` è un id, `model` `eleven_multilingual_v2`, `language` `"it"`,
  `settings` `{stability: 0.4, similarity_boost: 0.75, style: 0.4, use_speaker_boost: true}`. Chiave `ELEVENLABS_API_KEY`.
  Voce italiana usata finora nei progetti: `gfKKsLN1k0oYYN9n2dXX`.
- `openai`: `model` `gpt-4o-mini-tts`, `voice` `coral`..., `instructions` (tono, pronuncia). Chiave `OPENAI_API_KEY`.
- `http`: un TTS compatibile OpenAI su `url` (`/v1/audio/speech`), senza chiave salvo `key_env`.

`max_tempo` (1.15): quanto si può accelerare una riga che sfora. `music_duck_db` (-14): quanto scende la musica sotto
la voce. `chars_per_s` (14): la stima di `check` prima della sintesi. `say[].voice` cambia voce per una riga (dialoghi), `say[].language` la lingua (una battuta inglese in un video italiano).

## Musica

`music`: `"music/traccia.mp3"` (dall'inizio, sfumata alla fine) oppure
`{file, parts: [[da, a], ...], crossfade: 0.12, gain_db: -10, start, fade_in: 0.6, fade_curve: "tri"}`: i pezzi si uniscono in ordine con
dissolvenze brevi e il risultato finisce con il video (la chiusura vera della traccia cade sulla chiusura). Taglia sui confini di battuta.
`fade_in`: i secondi in cui la musica sale dal silenzio (un'apertura di sola musica che cresce, prima della voce);
`fade_curve`: la curva di `afade` di ffmpeg (`tri` lineare, `qua` o `cub` più lente all'inizio).
