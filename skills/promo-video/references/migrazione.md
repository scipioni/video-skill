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
| `fx.zoom` di colorme (`{t, s, x, y}` in %) | `camera` `{at, zoom, x, y}` in pixel della ripresa (x = % × larghezza / 100) |
| clip `call` di sofia | `say` con `voice` per riga (le voci dei due interlocutori) e una scena del progetto per la grafica; `audio` per una registrazione vera |
| `board.out`, `board.final` | `out`; il finale si copia con `render --final` in `final/promo<-name>-<data>.mp4` |
| `node render.mjs`, `node capture.mjs`, ... | `promo render`, `promo capture`, ... |

Procedura:

1. Copiare `storyboard.json` così com'è, aggiungere `brand` (logo, dominio, colori) se mancava.
2. Spostare scene, stili e logo da `compose.html` a `scenes.js`; accesso e azioni a `hooks.mjs`.
3. `promo check`: dice quali clip, scene e segni non tornano.
4. Le riprese esistenti in `out/shots/` restano valide (stesso formato): `promo render --still` su alcuni momenti e
   confronto con i provini del vecchio finale, prima di rifilmare.
5. Togliere i file della vecchia catena (`capture.mjs`, `compose.html`, `render.mjs`, `voice.mjs`, `keys.js`,
   `stills.mjs`, `package*.json`, `node_modules/`) solo dopo che il render nuovo è stato guardato e approvato.
