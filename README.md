# video-skill

La skill `promo-video` per Claude Code: crea i video promozionali dei progetti, dallo storyboard all'MP4. Riprende
l'app vera con Playwright (in tempo reale o fotogramma per fotogramma), monta scene a schema animate con GSAP,
titoli, transizioni, voce sintetica e musica, e rende con Chrome sulla GPU e ffmpeg.

Nasce dalle copie della stessa catena nelle cartelle `promo/` di camelia, kamelia, galileo-assistant, galileo-cve,
sofia, sofia-livekit, smalleye e colorme: qui il motore è uno solo e nel progetto restano solo le sue parti
(`storyboard.json`, `scenes.js`, `hooks.mjs`).

## Struttura

```
skills/promo-video/
  SKILL.md                 il procedimento che Claude segue
  references/              storyboard, scene e hook, lezioni, migrazione dalle vecchie copie
  engine/                  il motore: promo.mjs (CLI), lib/ (ripresa, voce, musica, render, controllo), compose/ (compositore)
  templates/promo/         lo scheletro che `promo init` copia nel progetto
examples/demo/             un progetto minimo completo e la prova del motore (prova.sh)
```

## Installazione

Requisiti: Node 20 o più recente, ffmpeg/ffprobe, Google Chrome (`/usr/bin/google-chrome-stable`, altrimenti `chrome`
nello storyboard o `PROMO_CHROME`), una GPU per rendere in fretta (`--cpu` senza). Per la voce una chiave ElevenLabs
o OpenAI nell'ambiente, nel `.env` del progetto o in `~/.config/promo-video/env`.

```sh
cd /lab/video-skill/skills/promo-video/engine && npm ci
ln -s /lab/video-skill/skills/promo-video ~/.claude/skills/promo-video
```

Comodo nella shell (fish):

```fish
function promo; node ~/.claude/skills/promo-video/engine/promo.mjs $argv; end
```

## Uso

In Claude Code basta chiedere un video promozionale del progetto: la skill guida il lavoro (copione da approvare,
riprese, voce, anteprime, finale). A mano, dalla cartella `promo/` del progetto:

```sh
promo init            # scheletro
promo check           # storyboard contro riprese, segni e frasi
promo still /percorso --as persona
promo capture
promo voice           # a pagamento, con cache per riga
promo render --still 12.5 | --scale 0.5 | --final
promo sheet out/preview.mp4
promo web final/promo-<data>.mp4   # versione web: 1080p H.264 (la fa anche render --final)
```

## Sviluppo del motore

Una modifica al motore vale per tutti i progetti: dopo ogni modifica `examples/demo/prova.sh` e uno sguardo ai provini.
Ciò che serve a un solo progetto va nei suoi `hooks.mjs`/`scenes.js`, non qui.
