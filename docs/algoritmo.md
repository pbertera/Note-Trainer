# Scelta delle note e giudizi

Come Note Trainer giudica ogni nota e decide quale mostrare dopo. Il codice è in `js/core.js`:
`record`, `analyse`, `weight` e `pickNote`.

## Che cos'è una «nota»

Ogni posizione in ogni chiave viene seguita a parte. Il Mi sulla prima linea e il Mi nel quarto
spazio della chiave di Sol sono due note diverse, e il Do sul primo taglio sotto il rigo in chiave
di Sol è una nota diversa dal Do in chiave di Fa. Una nota è identificata da una chiave come
`treble:0` (chiave e posizione, dove 0 è la prima linea).

Le note che possono uscire dipendono dalle impostazioni di chiave e di estensione (`buildPool`).

## Cosa viene registrato

Dopo ogni risposta, la nota conserva:

- il numero totale di risposte e di quelle giuste, usati solo per i totali nella pagina delle
  statistiche;
- le **ultime 20 risposte**, ognuna con la nota data (`null` se il tempo è scaduto), il tempo
  impiegato e se è stata data a voce. Le risposte più vecchie vengono scartate.

Il tempo non viene registrato (`null`) quando supera 15 secondi, quando il tempo è scaduto o
quando la misura non è attendibile (per esempio dopo aver modificato il campo del timer durante
una domanda). La risposta conta comunque; manca solo il tempo.

## Giudizio di una nota

I giudizi usano solo le ultime 20 risposte, così seguono i progressi recenti.

| Giudizio | Condizione |
|---|---|
| Mai proposta | nessuna risposta |
| Pochi dati | meno di 3 risposte |
| Da ripassare | precisione sotto l'80% |
| Giusta ma lenta | precisione almeno dell'80%, e più di metà delle risposte giuste cronometrate oltre la soglia di lentezza |
| Va bene | tutti gli altri casi |

- **Precisione:** risposte giuste divise per tutte le risposte recenti. Un tempo scaduto è una
  risposta sbagliata.
- **Soglia di lentezza:** 3 secondi per le risposte date con i tasti o la tastiera, 4 secondi per
  quelle a voce, perché il tempo comprende il ritardo del motore vocale.
- **Tempo mediano:** la mediana delle risposte giuste cronometrate.
- **Confusa con:** la nota sbagliata data più spesso. I tempi scaduti qui non contano.

## Scelta della nota successiva

Con «Proponi più spesso le note difficili» attiva, ogni nota candidata riceve un peso:

```
meno di 3 risposte recenti:  peso = 3
altrimenti:                  peso = 1 + 6 × tasso di errore  (+ 1,5 se è lenta)
```

dove il tasso di errore è `1 − precisione`. La nota successiva viene estratta a caso, con una
probabilità proporzionale al suo peso. La nota appena mostrata è esclusa, quindi la stessa nota
non esce mai due volte di fila.

Con l'opzione disattivata ogni nota ha peso 1: una scelta casuale uniforme, sempre senza
ripetizioni immediate.

### Esempi

| Nota | Peso |
|---|---|
| Sempre giusta e veloce | 1 |
| Giusta ma lenta | 2,5 |
| Sbagliata 1 volta su 4 | 2,5 |
| Nuova, o con meno di 3 risposte | 3 |
| Sbagliata 1 volta su 2 | 4 |
| Sbagliata 1 volta su 2 e lenta | 5,5 |
| Sempre sbagliata | 7 |

Con 11 note sul rigo, se 10 hanno peso 1 e una è sbagliata metà delle volte (peso 4), quella nota
esce 4 / 14 ≈ 29% delle volte invece di 1 / 11 ≈ 9%. In pratica a ogni estrazione la nota
precedente è esclusa, quindi le cifre esatte variano un po'.

### Perché questi numeri

- **Peso 3 per le note nuove:** raccoglie presto qualche risposta su ogni nota, così tutte possono
  essere giudicate, senza che le nuove soffochino quelle già note come difficili.
- **Il tasso di errore conta di più** (fino a +6): una nota letta male pesa più di una letta
  lentamente.
- **Il peso minimo è 1**, così anche le note conosciute continuano a uscire e restano fresche.

Questi valori sono un punto di partenza ragionevole, non il risultato di uno studio.

## Limiti

- **Recupero graduale:** quando una nota migliora, il suo peso scende lentamente, man mano che i
  vecchi errori escono dalle ultime 20 risposte.
- **Le confusioni non vengono usate:** se scambi Re e Mi, l'app non propone più spesso Re e Mi
  insieme.
- **Nessun ripasso dilazionato:** una nota imparata bene torna con la frequenza normale, non a
  intervalli crescenti.
- **Le posizioni sono indipendenti:** imparare il Mi sulla prima linea non migliora il giudizio
  del Mi nel quarto spazio, anche se sono entrambi Mi.

## Costanti

Tutte in `js/core.js`, tranne i pesi, che sono in `weight()`:

| Costante | Valore | Significato |
|---|---|---|
| `HISTORY` | 20 | Risposte recenti conservate per nota |
| `MIN_ANSWERS` | 3 | Risposte necessarie per un giudizio |
| `GOOD_ACCURACY` | 0,8 | Precisione sotto la quale una nota va ripassata |
| `SLOW_MS` | 3000 / 4000 | Soglia di lentezza per tasti / voce, in millisecondi |
| `MAX_TIMED_MS` | 15000 | I tempi più lunghi non vengono registrati |
