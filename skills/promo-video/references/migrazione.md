# Portare una vecchia cartella promo/ sul motore condiviso

Prima del motore ogni progetto aveva una copia propria della catena (`capture.mjs`, `compose.html`, `render.mjs`,
`voice.mjs`, `keys.js`, `stills.mjs`, `package.json`). Lo storyboard resta quasi uguale; cambiano i posti del
codice del progetto. Non serve migrare un video finito: si migra quando lo si deve rifare o aggiornare.

| Prima | Dopo |
|---|---|
| scene in `compose.html` (`const SCENES = { trust(c) {...} }`) | `scenes.js`: `export const scenes = { trust(c, kit) {...} }`; i globali `$`, `node`, `wire`, `drawIn`, `flow`, `svgEl`, `gsap`, `W`, `H` arrivano da `kit` (destrutturarli) |
| stili delle scene in `compose.html` | `export const css` di `scenes.js` (solo quelli delle scene: quelli generici sono già nel motore) |
| `LOGO` SVG in `compose.html` | `logo.svg` + `brand.logo`; l'animazione dei petali diventa quella generica del logo (o un overlay del progetto) |
| URL nella barra (`kamelia.azienda.it` scritto nel codice) | `brand.domain` |
| colori `:root` | `brand.accent`, `accent2`, `accent3` (ex `--violet`), `bg`, `ink` |
| `accesso.mjs` / `session.mjs` | `hooks.signIn` |
| `film.mjs`, init script nel `capture.mjs` (banner nascosti, testi sostituiti) | `capture.hide_text` / `capture.hide`, oppure `hooks.prepare` |
| azione `dialog` di `capture.mjs` (kamelia) | `hooks.actions.dialog` (esempio in `scene-e-hook.md`) |
| `data.mjs` (`loadData`) | `hooks.data` |
| capture.mjs di smalleye (viewer guidato fotogramma per fotogramma) | `mode: "frames"` + `hooks.open/frame/ready` |
| capture.mjs di colorme (azioni con `t`, cursore disegnato nella pagina) | `mode: "frames"`, stesse azioni; il cursore lo disegna il compositore dai segni; `clip: "photo"` → `clip: {testid: "photo-canvas"}`, i `[fx, fy]` con `canvas` |
| clip senza `kind` (smalleye, colorme) | restano così: senza `kind` e con `shot` è `full` |
| `video.capture_css_width` / `css_width` / `css_height` | `viewport` della ripresa (o `capture.frames_viewport`) |
| `music` stringa + `music_gain_db` | `music: {file, gain_db}` |
| `fx.zoom` di colorme (`{t, s, x, y}` in %: il punto resta fermo) | `camera` `{at, zoom, x, y}` in pixel della ripresa: la camera porta il punto al centro, quindi per la stessa inquadratura x = p + (w/2 − p) / zoom con p = x% × w / 100 (idem per y) |
| clip `call` di sofia | `say` con `voice` per riga (le voci dei due interlocutori) e una scena del progetto per la grafica; `audio` per una registrazione vera |
| target di colorme: `within` = data-testid, nomi esatti | `within` è un selettore CSS (`[data-testid=ral-results]`); `role`+`name` e `label` vanno con `exact: true` (il default ora è parziale) |
| `{tap, wait}` nel `setup`, `wait` dopo un'azione a tempo, `hideCursor`, `hover: true` | `{tap}` + `{wait}`; `settle`; `{t, cursor: "hide"}`; `follow_mouse: true` |
| `cursor_from` | non serve: il cursore entra dal primo obiettivo |
| `board.out`, `board.final` | `out`; il finale si copia con `render --final` in `final/promo<-name>-<data>.mp4` |
| `node render.mjs`, `node capture.mjs`, ... | `promo render`, `promo capture`, ... |

Differenze di stile trovate migrando camelia, galileo-assistant, galileo-cve, kamelia, smalleye e sofia (2026-12-17),
da rimettere nel `css` di `scenes.js` quando il confronto dei fermi le mostra:

- `.node`: il motore usa `box-sizing: border-box`, le vecchie `compose.html` no: riquadri più stretti e testo a capo
  altrove. `.scene .node { box-sizing: content-box; }` li riporta uguali.
- Nomi di classe già usati dal motore (`.ring`, `.counter`, ...): rinominarli con un prefisso del progetto.
- `size` su `title`/`outro` non c'è più: dimensione e spaziatura del testo nel css del progetto.
- I riflessi dello sfondo prendono i colori da `accent2`, `accent3`, `accent`: per altri colori, regole sui
  `#bg .blob:nth-child(n)` (dipendono dall'ordine degli elementi).
- L'animazione dei petali del logo non c'è: il logo entra intero (scala e rotazione).
- Colonne della `split` e ritaglio della `stack` possono stare qualche decina di px altrove: `left` della stack,
  css per la split.

Procedura:

1. Copiare `storyboard.json` così com'è, aggiungere `brand` (logo, dominio, colori) se mancava.
2. Spostare scene, stili e logo da `compose.html` a `scenes.js`; accesso e azioni a `hooks.mjs`.
3. `promo check`: dice quali clip, scene e segni non tornano.
4. Le riprese esistenti in `out/shots/` restano valide (stesso formato): `promo render --still t1,t2,...` su alcuni
   momenti (i fermi vanno in `out/still-<t>.png`: attenti a non sovrascrivere fermi vecchi che servono) e confronto con
   gli stessi istanti del vecchio finale (`ffmpeg -ss t -i final/... -frames:v 1`), prima di rifilmare.
5. **Cache della voce**: la vecchia catena calcolava l'hash delle frasi senza `instructions` e `url`
   (`[provider, model, voice, language, settings, text]`); il motore li include. Prima di `promo voice` copiare ogni
   `out/voice/<vecchio>.wav` sul nome nuovo (`[provider, model, voice, language, settings, instructions, url, text]`,
   sha1, primi 12 caratteri), altrimenti si ripagano tutte le frasi. Fatto così per colorme (2026-12-16).
6. Togliere i file della vecchia catena (`capture.mjs`, `compose.html`, `render.mjs`, `voice.mjs`, `keys.js`,
   `stills.mjs`, `package*.json`, `node_modules/`) solo dopo che il render nuovo è stato guardato e approvato.
