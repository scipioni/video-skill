# Video promozionale

Fatto con la skill `promo-video` (motore in `~/.claude/skills/promo-video/engine`). Qui ci sono solo le parti
del progetto: `storyboard.json` (tutto ciò che il video mostra e dice), `scenes.js` (scene a schema),
`hooks.mjs` (accesso, azioni, dati), `music/`. `out/` (riprese, voce, anteprime) e `final/` non sono versionati.

```sh
promo() { node ~/.claude/skills/promo-video/engine/promo.mjs "$@"; }   # fish: function promo; node ~/.claude/skills/promo-video/engine/promo.mjs $argv; end
promo check                      # storyboard contro riprese, segni e frasi
promo still /percorso --as persona   # fermo immagine per provare le inquadrature
promo capture [--only id]        # riprese in out/shots/<id>/
promo voice                      # voce e colonna sonora (a pagamento: solo le righe nuove)
promo render --still 12.5        # un fotogramma
promo render --scale 0.5         # anteprima, out/preview.mp4
promo render --final             # finale in final/promo-<data>.mp4 con i provini
```

## Come si gira

- App: (come avviarla per le riprese, con quali dati, quali persone)
- Chiavi: `ELEVENLABS_API_KEY` dall'ambiente o dal `.env` della radice; mai nei file versionati.

## Versione finale

| Scena | Durata | Cosa mostra |
|---|---|---|
