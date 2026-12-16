#!/usr/bin/env bash
# Prova completa del motore sull'esempio: check, riprese, voce (TTS finto), fotogrammi, anteprima, provini.
# Da lanciare dopo ogni modifica al motore; poi guardare out/preview-provini.jpg.
set -euo pipefail
cd "$(dirname "$0")/promo"
PROMO="node ../../../skills/promo-video/engine/promo.mjs"
node ../tts-finto.mjs & TTS=$!
trap 'kill $TTS' EXIT
sleep 0.5
$PROMO capture
$PROMO voice
$PROMO check
$PROMO check storyboard-verticale.json
for s in 2.5 6 10.2 13.9 16.5 19 22.5; do $PROMO render --still $s --scale 0.5; done
$PROMO render storyboard-verticale.json --still 9 --scale 0.5
$PROMO render --scale 0.5
$PROMO sheet out/preview.mp4 --every 1 --width 320
