# Lezioni dai video già fatti

Raccolte dai promo di camelia, kamelia, galileo-assistant, galileo-cve, sofia, sofia-livekit, smalleye (vrealcam) e
colorme (colorami). Ogni progetto tiene le sue note specifiche nel README di `promo/`.

## Racconto

- Arco che ha funzionato: il problema in una scena a schema (7-8 s) → una frase a tutto schermo («Ogni numero con la
  sua firma.») → titolo con logo → 4-6 funzioni nell'app, una per clip → 2-4 scene su ciò che distingue il
  prodotto (dati in casa, connettori, tracciabilità) → «in arrivo» con un badge → chiusura con promessa e tag.
- Durata: 2:00-2:40 per il video completo, circa 45-60 s per il verticale. Clip dell'app di 5-17 s, scene di 7-15 s.
- Una frase di voce per idea, 14 caratteri al secondo circa; lasciare 0.3-0.6 s all'inizio di ogni clip prima della voce.
- Il «in arrivo» si mostra con scene a schema, mai fingendo che esista nell'app; dirlo anche nella voce.
- Ogni affermazione va tenuta vera rispetto al codice e alla documentazione del progetto (architettura, agent.toml,
  specifiche): rileggerle prima di scrivere il copione e quando lo stato cambia (una piattaforma passa da «in arrivo»
  a supportata: aggiornare la scena).
- Richieste dell'utente sul tono restano scritte nel README di `promo/` (es. colorami: niente indirizzo, niente «gratis»).

## Riprese

- Sempre su un'istanza demo o una copia pseudonimizzata (galileo-assistant: `pseudo.py` sostituisce in un solo passo
  ogni persona, organizzazione e repository in tutte le colonne di testo, poi `--audit` cerca ciò che resta). Mai
  l'istanza del banco di prova né produzione.
- Lo stato della demo conta: le prove a mano lasciano avvisi, conversazioni e richieste che finiscono nelle riprese.
  Scrivere nel README cosa deve esserci prima di rifilmare e in che ordine girare le riprese che dipendono l'una
  dall'altra. Le righe si trovano per titolo o commit, non per posizione.
- Pulsanti irreversibili («Approva», «Registra la valutazione») solo indicati con `hover`: la demo resta uguale.
- Le risposte dei modelli cambiano a ogni ripresa: rileggerle prima del montaggio, rifilmare solo quella ripresa
  (`--only`). Se un provider passa alla riserva lo scrive a schermo: usare quello che risponde.
- Pagine con connessioni che non si chiudono (eventi live) fanno aspettare `goto`: passare da una pagina all'altra
  con i clic.
- Le attese vere (un agente che lavora 3 minuti) si accelerano con `time` nella clip, con il badge «▶▶ ×N»; le parti
  da leggere (domanda, risposta, approvazione) vanno a velocità 1.
- Banner di sviluppo, guide di benvenuto, segni «dev» si nascondono (`capture.hide_text`, `local_storage`,
  `hooks.prepare`): non fanno parte del prodotto che vede un cliente.
- I target migliori sono quelli degli e2e: `data-testid` ed etichette accessibili. Se cambiano, `capture --only`
  fallisce su quella ripresa con `out/failed-<id>.png`.
- WebGL e viewer: ripresa `frames` con GPU, autopan e inerzia spenti, lo stato guidato dagli hook: ripresa identica
  ogni volta. Contenuti che cambiano col tempo (la luce di una webcam, l'archivio che ruota) si filmano subito.
- Verticale: riprese con viewport da telefono (`viewport: [430, 932], mobile: true`, o `540` di larghezza a scala 2):
  una ripresa da desktop in 9:16 viene minuscola.

## Voce

- ElevenLabs `eleven_multilingual_v2`, voce italiana `gfKKsLN1k0oYYN9n2dXX`, stability 0.4, similarity 0.75, style 0.4.
- Pronuncia: nelle frasi `say` le parole straniere come si pronunciano («chèi-pi-ài», «èss-chiu-èl», «Ghitèa», «uòt if»,
  «fòrcast», «Vi-rial-kam»), gli accenti dove la voce sbaglia («Colòrami», «panoràmiche»); a schermo la grafia normale.
  Verificare con `voice --try <voce> --text "..."` e ascoltare.
- La trascrizione di ElevenLabs (Scribe) non basta: scrive la parola giusta anche quando la voce dice «clod» per
  «cloud» o «straiming» per «streaming». Meglio un riconoscitore di fonemi, `facebook/wav2vec2-xlsr-53-espeak-cv-ft`
  (transformers, dà IPA), confrontato con `espeak-ng -v en-us --ipa "parola"`; ogni sintesi è diversa, quindi va
  controllata la ripresa usata nel video (il pezzo della colonna sonora), non una prova a parte.
- Le parole inglesi già entrate nell'italiano («streaming», «cloud», «LiveKit») si scrivono in inglese: la grafia
  fonetica («strìming», «Claud») le peggiora. La grafia fonetica serve per sigle e nomi meno comuni.
- Le righe che sforano: accorciare la frase o anticipare `at`; l'accelerazione oltre 1.15 si sente.
- Le voci di un dialogo recitato (una telefonata) sono un ripiego dichiarato: quando c'è, una registrazione vera
  (non di clienti) va in `audio` della clip.

## Musica

- Una traccia di ElevenLabs Music generata per smalleye (`/lab/smalleye/promo/out/music-*.mp3`) è stata riusata in più
  video: va bene come provvisoria, dirlo nel README. Generarne una nuova costa: chiedere.
- Per adattare una traccia alla durata: `music.parts` tagliati sui confini di battuta, con la fine vera della traccia
  sulla chiusura. Gli accenti forti della musica (salti di diversi dB in `ffmpeg -af astats` ogni 0.1 s) si usano per
  i momenti visivi (un `flash`, una rivelazione).
- `gain_db` -10/-12 e `music_duck_db` -14: la musica non deve mai coprire la voce.

## Montaggio e verifica

- Prima i fotogrammi singoli (`render --still`) nei punti delicati, poi l'anteprima a metà scala e i provini, poi il
  finale. Leggere i provini cercando: titoli tagliati, clip ferme su un fotogramma (ripresa più corta della clip),
  cursore fuori posto, testo illeggibile perché lo zoom è troppo basso.
- Tempi indicativi con la GPU: anteprima di 2:40 a metà scala in un paio di minuti; finale 2560x1440 circa 6 minuti
  con 8 lavori in parallelo.
- Crediti nella chiusura (`credits`) per foto, mappe, dati con licenza (OpenStreetMap, Wikimedia, Wikipedia): tenerli.

## Pubblicazione

- I master in `final/` (1440p, 30-45 Mbit/s) sono troppo pesanti per il web. `render --final` scrive anche la versione
  web, e `promo web <master.mp4>` la rifà da un master già pronto: un solo MP4 H.264 (High 4.1, yuv420p, AAC,
  faststart) col lato corto a 1080 (1920x1080 orizzontale, 1080x1920 verticale), al più 8 Mbit/s. H.264 e non WebM:
  si vede su ogni telefono, iPhone compreso, e parte mentre scarica. Un orizzontale a 1080p si guarda bene su un
  telefono girato in orizzontale, se i testi delle scene non scendono sotto i 20 px del palco 1920.
- Poster: `ffmpeg -ss 3 -i nome-web.mp4 -frames:v 1 -q:v 3 nome.jpg`.
- Una pagina che mostra il verticale sugli schermi in verticale e l'orizzontale altrove, con i tag Open Graph assoluti
  (smalleye: `promo/web/index.html`).
