# Esempio: Taccuino

Un progetto minimo per il motore `promo-video`: `site/` è una piccola app statica (aperta come `file://`), `promo/` ha
ciò che un progetto vero tiene in `promo/`: `storyboard.json` (orizzontale), `storyboard-verticale.json` (9:16,
stesse riprese), `scenes.js` (una scena a schema), `logo.svg`.

Usa una ripresa `screencast` (`aggiungi`) e una `frames` (`numeri`), le clip `scene`, `blank`, `app`, `full`,
`outro`, le transizioni `flash`, `rise`, `scan`, `zoomblur`, `fade`, `slide`, `wipe`, le sovrimpressioni `title`,
`lower`, `counters`, `badge`, `big`. La voce usa il provider `http` contro `tts-finto.mjs` (un tono, gratis).

```sh
./prova.sh        # tutta la catena, circa un minuto; poi guardare promo/out/preview-provini.jpg
```
