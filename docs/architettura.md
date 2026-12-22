# Architettura e sviluppo

HTML, CSS e JavaScript senza framework né build. Gli script sono classici, non moduli ES, perché i
moduli non si caricano da `file://` e l'app deve aprirsi con un doppio clic. Condividono l'oggetto
globale `NT` e si caricano in quest'ordine:

| File | Ruolo |
|---|---|
| `js/glyphs.js` | Contorni SVG delle chiavi e della testa di nota |
| `js/core.js` | Logica pura: note, scelta della domanda, statistiche, validazione |
| `js/voice.js` | Caricamento di Vosk, interpretazione dei risultati, ciclo di vita del microfono |
| `js/text.js` | Testi che cambiano durante l'uso, nomi delle note (i testi fissi sono in `index.html`) |
| `js/staff.js` | Disegno del pentagramma |
| `js/app.js` | Interfaccia, eventi, salvataggio |

## Modello delle note

Una nota è `{ clef, pos, step }`. `pos` conta linee e spazi dal basso (0 = prima linea,
8 = quinta); `step` va da 0 (Do) a 6 (Si) e si ricava da chiave e posizione.

## Dati salvati

In `localStorage`, con prefisso `notetrainer.v1.`:

- `settings`: le impostazioni.
- `stats`: per ogni nota, ad esempio `"treble:3"`, il totale `n`, le giuste `ok` e le ultime 20
  risposte `r`, ognuna con `a` (step risposto, `null` se il tempo è scaduto), `t` (millisecondi o
  `null`) e `v` (a voce).

I dati vengono validati al caricamento. `?store=nome` usa un archivio separato.

## Scelta della domanda

Estrazione casuale pesata, che favorisce le note che sbagli o leggi lentamente. Giudizi, pesi,
esempi e limiti sono descritti in [algoritmo.md](algoritmo.md).

## Voce

`vendor/vosk` contiene vosk-browser (Vosk compilato in WebAssembly) e un piccolo modello italiano.
Si caricano solo alla prima attivazione della voce. La libreria conserva il modello estratto in
IndexedDB.

Il riconoscitore riceve una grammatica fissa: le sette note, le forme accentate `dò` e `sì` (voci
distinte nel modello) e `[unk]`. È importante: in una prova con voce sintetica, la grammatica
ristretta ha riconosciuto 28 note su 28, mentre il vocabolario libero ha sbagliato quasi tutto.

Il motore invia ogni frase più volte, prima provvisoria e poi definitiva. Il parser:

- accetta un testo provvisorio solo se dà la nota giusta e resta uguale per 4 blocchi audio (circa
  un terzo di secondo). Il motore ipotizza spesso «la» per un attimo prima di «do», cosa che
  altrimenti trasformerebbe errori in risposte giuste;
- conta un errore solo sul testo definitivo;
- se il motore chiude la frase vuota dopo aver ipotizzato una nota (cioè la scarta), usa
  l'ultima ipotesi come testo definitivo, purché sia comparsa almeno 2 volte. Succede spesso con
  note dette in fretta; un'ipotesi vista una volta sola può essere rumore e viene ignorata;
- segna le parole già usate, così non valgono per la nota successiva.

La prima regola favorisce leggermente l'utente: è voluto.

Per la diagnostica, `createVoice` accetta `onHeard`, chiamato per ogni testo del motore con la
decisione presa; l'interfaccia lo mostra se è attiva «Mostra cosa sente il riconoscimento».

`Vosk.createModel` ignora gli errori di caricamento e dopo un download fallito resterebbe in
attesa per sempre, quindi `voice.js` usa direttamente `Vosk.Model`.

Nel dicembre 2026 è stato valutato sherpa-onnx: i suoi due modelli di dimensioni ragionevoli che
includono l'italiano hanno riconosciuto 14 e 0 delle stesse 28 note, però senza vocabolario
ristretto.

## Modifiche frequenti

- **Nuova chiave:** aggiungi la sua prima linea in `BOTTOM_LINE`, il glifo e i testi; poi cerca
  `treble` e `bass` negli altri file.

## Test

`tests/tests.js` copre la logica e l'interfaccia; i test dell'interfaccia aprono l'app in un
iframe e richiedono HTTP. `tests/run.py` avvia un server e un browser, e termina con codice 1 se
qualcosa fallisce. Quasi tutti i test della voce usano un motore finto. Uno, eseguito solo da
`run.py`, fa ascoltare al motore vero la voce sintetica in `tests/audio` (creata con eSpeak NG, voce `it+m3`: con la voce predefinita un «mi» troppo breve viene a
volte scartato dal motore).
Per una voce reale usa `experiments/vosk`, disponibile solo in locale perché esclusa dal
repository.
