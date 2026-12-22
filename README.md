# Note Trainer

Applicazione web per migliorare nella lettura delle note musicali. Gira interamente nel browser:
nessun server applicativo, nessun account, nessuna dipendenza da installare.

- Chiave di Sol, di Fa o entrambe.
- Note nel rigo, con tagli addizionali (da 1 a 4) o solo sui tagli.
- Risposta con i tasti sullo schermo, con la tastiera o a voce.
- Statistiche per ogni nota: cosa ripassare, cosa va bene, con quale nota ti confondi.
- Sessioni da 10, 20 o 50 note giuste, o senza limite.
- Timer facoltativo, in secondi per nota.
- Le note difficili vengono proposte più spesso (si può disattivare).
- Desktop e mobile, tema chiaro e scuro.

L'interfaccia è in italiano e le note si chiamano Do Re Mi Fa Sol La Si.

**Usala subito:** <https://pbertera.github.io/Note-Trainer/>

Il codice è su <https://github.com/pbertera/Note-Trainer>.

## Avvio in locale

Servi la cartella in locale:

```sh
python3 -m http.server 8000
```

Poi apri <http://localhost:8000>. Funziona anche il doppio clic su `index.html`, ma senza voce.

## Pubblicazione

L'app è pubblicata con GitHub Pages dal ramo `main`, cartella principale, senza nessuna
compilazione: ogni `git push` aggiorna il sito in uno o due minuti. Il file `.nojekyll` fa servire i
file così come sono.

GitHub Pages usa HTTPS, quindi la voce funziona anche dal telefono. Le statistiche restano nel
browser di ogni dispositivo e sono separate per indirizzo: quelle raccolte su `localhost` non
compaiono sul sito pubblicato.

## Container con Podman

```sh
podman build -t notetrainer .
podman run -d --name notetrainer -p 127.0.0.1:8080:8080 notetrainer
```

Poi apri <http://localhost:8080>. L'immagine aggiunge a nginx solo i file dell'app; nginx gira
con un utente non root.

```sh
podman logs notetrainer     # mostra i log
podman stop notetrainer     # ferma
podman start notetrainer    # riavvia
podman rm -f notetrainer    # elimina il container
```

Dopo una modifica al codice elimina il container, poi ripeti `build` e `run`.

**Dalla rete locale:** usa `-p 8080:8080` e apri `http://<IP-del-computer>:8080` (se serve, apri
la porta nel firewall). Da un altro dispositivo la voce non funziona, perché il microfono richiede
HTTPS: metti davanti al container un reverse proxy con certificato.

Le statistiche stanno nel browser, non nel container: eliminarlo non le cancella. Sono però legate
all'indirizzo, quindi cambiando porta o nome host si riparte da zero.

## Risposta a voce

Il riconoscimento avviene dentro la pagina, con [Vosk](https://alphacephei.com/vosk/): la voce
non dipende dal riconoscimento vocale del browser. **L'audio non lascia mai il dispositivo.**

- Al primo uso scarica circa 50 MB, che il browser poi conserva.
- Il microfono richiede `localhost` o HTTPS.
- Provato in Firefox su Linux. Chrome, Edge, Safari e i telefoni dovrebbero funzionare, ma non
  sono stati provati.
- Il motore conosce solo le sette note, quindi può scambiare altre parole per una nota (per
  esempio «no» per «do»).

La cartella `experiments/vosk` contiene una pagina di prova che misura quanto il motore ti capisce.
È esclusa dal repository (`.gitignore`), quindi è disponibile solo in locale.

## Test

```sh
python3 tests/run.py                  # primo browser trovato
python3 tests/run.py google-chrome    # un browser specifico
```

Servono Python 3 e un browser. In alternativa, con il server locale attivo, apri
<http://localhost:8000/tests/>. I test usano un archivio separato e non toccano le tue
statistiche.

## Documentazione

- [Guida all'uso](docs/guida.md)
- [Architettura e sviluppo](docs/architettura.md)
- [Scelta delle note e giudizi](docs/algoritmo.md)

## Crediti

Le chiavi e la testa di nota derivano dal font [Bravura](https://github.com/steinbergmedia/bravura)
di Steinberg, con licenza SIL OFL 1.1. Il riconoscimento vocale usa
[vosk-browser](https://github.com/ccoreilly/vosk-browser) e un modello italiano di Vosk, entrambi
con licenza Apache 2.0: vedi [vendor/vosk](vendor/vosk/README.md).
