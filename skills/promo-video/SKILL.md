---
name: promo-video
description: Crea il video promozionale di un progetto software (web app, viewer, servizio con interfaccia), dallo storyboard al file MP4 finale. Riprende l'app vera con Playwright come la userebbe una persona, la monta con scene a schema animate, titoli, transizioni, voce sintetica (ElevenLabs/OpenAI) e musica, e la rende con Chrome e ffmpeg. Usala quando l'utente chiede un video promozionale, un promo, una demo video, un trailer o un video di presentazione di un suo progetto, un taglio verticale per i social, oppure di aggiornare, rifare le riprese o rimontare un video promo esistente (cartella promo/ di un progetto).
---

# Video promozionale di un progetto

Il motore sta in `engine/` accanto a questo file (installato una volta con `npm ci`). Nel progetto, in `promo/`,
restano solo le sue parti: `storyboard.json` (tutto ciò che il video mostra e dice), `scenes.js` (scene a schema
del progetto), `hooks.mjs` (accesso, azioni speciali, dati), `music/`, `logo.svg`. `out/` e `final/` non si versionano.

```sh
PROMO="node ~/.claude/skills/promo-video/engine/promo.mjs"   # da promo/ del progetto
$PROMO init [promo]          # scheletro (non sovrascrive)
$PROMO check                 # storyboard contro riprese, segni, frasi: da lanciare spesso
$PROMO still /percorso --as persona [--full]   # fermo immagine per esplorare e provare inquadrature
$PROMO capture [--only id]   # riprese → out/shots/<id>/
$PROMO voice [--try v1,v2]   # voce + musica → out/soundtrack.wav (A PAGAMENTO, con cache per riga)
$PROMO music                 # candidati ElevenLabs Music (A PAGAMENTO: chiedere prima)
$PROMO render --still 12.5   # un fotogramma → out/still-12.5.png
$PROMO render --scale 0.5    # anteprima → out/preview.mp4 (secondi o pochi minuti)
$PROMO render --final        # finale → final/promo-<data>.mp4 + provini + versione web (-web.mp4)
$PROMO sheet out/preview.mp4 --every 2   # provini: tutto il video in un'immagine
$PROMO web final/promo-<data>.mp4        # versione web di un master già fatto: 1080p H.264, <nome>-web.mp4
```

Ogni comando accetta come primo argomento un altro storyboard (`storyboard-verticale.json`): con `name` diverso
scrive voce e video propri senza toccare il taglio principale.

## Procedimento

1. **Capire il progetto.** Leggi README, CLAUDE.md, HANDOFF.md, la UI e le specifiche. Trova le 4-6 cose che
   contano per chi lo deve usare o comprare, non per chi lo sviluppa. Se c'è già `promo/`, leggi il suo README
   (sezione «Versione finale») e lo storyboard: probabilmente si tratta di aggiornare, non di rifare.
   Se è una copia della vecchia catena (compose.html, capture.mjs propri), vedi `references/migrazione.md`.
2. **Chiedere ciò che non si deduce** (una sola volta, insieme): pubblico e scopo, durata (di solito 1:30-2:40;
   45-60 s per il verticale), lingua e voce, dove gira l'app per le riprese (istanza demo con dati finti: mai
   produzione con dati veri), cosa è «in arrivo» e si può mostrare solo come schema, chiavi disponibili.
3. **Esplorare l'app** con `promo still` (come le varie persone, anche `--full`), guardando le immagini: cosa
   si vede bene a schermo, cosa va nascosto (banner di sviluppo, guide di benvenuto: `capture.hide_text`,
   `capture.local_storage`), quali dati demo mostrare.
4. **Scrivere il copione prima delle riprese**: arco problema → promessa (titolo) → funzioni viste nell'app →
   ciò che la distingue (scene a schema) → in arrivo → chiusura. Frasi brevi, una idea per clip, circa 14
   caratteri al secondo di voce. Ogni affermazione deve essere vera nel codice o nella documentazione:
   verificala. Mostra il copione all'utente (tabella clip / durata / voce / cosa si vede) e aspetta l'ok.
5. **`promo init`**, poi storyboard (`references/storyboard.md`), `hooks.mjs` per l'accesso e le azioni
   speciali, `scenes.js` per le scene a schema (`references/scene-e-hook.md`). `promo check`.
6. **Riprese**: `promo capture`. Se un'azione fallisce c'è `out/failed-<id>.png`: guardala. Controlla i segni
   (`out/shots/<id>/shot.json`) e qualche fotogramma; poi regola `time` (accelerare le attese), `camera` e
   `spots` sui segni. `promo check` di nuovo.
7. **Voce**: la prima volta conferma la spesa con l'utente; con `--try` si scelgono le voci a orecchio. Le righe
   che sforano vengono segnalate: accorciale o spostale, non alzare `max_tempo` oltre 1.15.
8. **Guardare prima di rendere tutto**: `render --still` sui momenti delicati (titoli, zoom, transizioni),
   leggi le immagini; poi anteprima a metà scala + `sheet`, leggi i provini. Correggi e ripeti.
9. **Finale**: `render --final`, provini finali, aggiorna la tabella «Versione finale» nel README di `promo/`.
   Si versionano storyboard, scene, hook, README, logo e musica con licenza; mai `out/`, `final/`, chiavi.

## Regole

- Le chiavi (`ELEVENLABS_API_KEY`, `OPENAI_API_KEY`) si leggono da ambiente, fish, `.env` del progetto o
  `~/.config/promo-video/env`: mai stamparle, mai scriverle in file versionati.
- Voce e musica costano: `voice` paga solo le righe nuove o cambiate (cache in `out/voice/`), `music` ogni
  prompt nuovo. Chiedi prima di generare musica e prima della prima sintesi di un video.
- Nelle riprese non si fanno azioni irreversibili su istanze vere: un pulsante «Approva» o «Elimina» si indica col
  cursore (`hover`), non si preme, a meno che l'istanza sia usa e getta.
- Numeri: quelli delle scene a schema sono illustrativi, quelli delle riprese vengono dai dati demo. Mai dati
  personali veri a schermo: istanza demo o copia pseudonimizzata.
- Pronuncia: nel testo `say` le parole inglesi si scrivono come si pronunciano («chèi-pi-ài», «uòt if»), gli
  accenti tonici si segnano («panoràmiche»); a schermo resta la grafia normale.
- Il motore è condiviso fra progetti: una correzione o una funzione generale va in `engine/` (repo
  `/lab/video-skill`), con l'esempio `examples/demo` riprovato; ciò che serve a un solo progetto va nei suoi
  `hooks.mjs`/`scenes.js`.

## Riferimenti

- `references/storyboard.md`: tutte le chiavi dello storyboard (riprese, azioni, clip, transizioni, sovrimpressioni, voce, musica).
- `references/scene-e-hook.md`: come scrivere `scenes.js` e `hooks.mjs`, con esempi.
- `references/lezioni.md`: cosa ha funzionato e cosa no nei video già fatti (ritmo, voce, musica, pubblicazione).
- `references/migrazione.md`: portare una vecchia cartella `promo/` (copia della catena) sul motore condiviso.
- `examples/demo` nella repo: un progetto completo minimo, utile come modello e come prova del motore.
