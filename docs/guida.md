# Guida all'uso

## Esercizio

Premi «Inizia». Compare una nota: indica il suo nome. L'ottava non conta.

- **Schermo:** tocca il tasto con il nome.
- **Tastiera:** `1`–`7` corrispondono a Do–Si.
- **Voce:** premi «Rispondi a voce» (in cima alle impostazioni, così si può attivare prima di
  iniziare), consenti il microfono e di' il nome della nota.

Dopo una risposta giusta compare subito la nota successiva. Dopo un errore vedi la nota corretta e
la sua posizione per 2,5 secondi; un tocco su un tasto fa proseguire prima.

«Pausa» ferma il timer, nasconde la nota e spegne il microfono. «Riprendi» continua la sessione
con una nota nuova e riaccende il microfono, se era acceso. Anche aprire le statistiche o passare
a un'altra scheda mette in pausa la sessione.

A fine sessione vedi errori, precisione e tempo mediano; le statistiche restano. «Nuova sessione»
ne avvia un'altra. Cambiare il limite dalla schermata finale non riapre la sessione: vale per la
prossima.

«Ricomincia», durante la sessione o in pausa, fa ripartire la sessione da zero. Le risposte già
date restano nelle statistiche.

## Timer

Con il timer, una barra mostra il tempo che resta per ogni nota. Quando finisce vedi la nota
corretta, e conta come errore nella sessione e nelle statistiche.

- Rispondendo a voce ci sono 1,5 secondi in più, perché il riconoscimento richiede un attimo.
- Il timer si ferma mentre si carica il motore vocale.
- La sessione non si ferma da sola se il tempo continua a scadere: prima di allontanarti premi
  «Pausa», altrimenti i tempi scaduti contano come errori.

## Impostazioni

| Voce | Effetto |
|---|---|
| Chiave | Sol, Fa, o una delle due a caso a ogni nota |
| Note: Nel rigo | Le 11 note senza tagli, comprese quelle appena sotto e sopra il rigo |
| Note: Rigo e tagli | Le precedenti più quelle con tagli addizionali |
| Note: Solo tagli | Soltanto le note con tagli addizionali |
| Tagli addizionali, massimo | Quanti tagli al massimo, sopra e sotto |
| Note giuste per sessione | La sessione finisce dopo 10, 20 o 50 risposte giuste, oppure mai. Gli errori non contano per il limite |
| Secondi per nota | Tempo per ogni nota, da 0,5 a 60. Si possono usare decimali, con la virgola o il punto. Vuoto significa nessun timer |
| Proponi più spesso le note difficili | Se attiva, le note che sbagli o leggi lentamente escono più spesso |

## Statistiche

Ogni posizione sul rigo viene seguita a parte, in ciascuna chiave: il Mi sulla prima linea e il Mi
nel quarto spazio sono due note diverse.

Ogni nota riceve un giudizio basato sulle sue **ultime 20 risposte**:

| Giudizio | Significato |
|---|---|
| Mai proposta | Mai uscita |
| Pochi dati | 1 o 2 risposte; la mappa mostra quante |
| Da ripassare | Meno dell'80% di risposte giuste |
| Giusta ma lenta | Almeno l'80% giuste, ma più di metà delle risposte giuste cronometrate oltre 3 secondi (4 a voce) |
| Va bene | Precisa e veloce |

La soglia per la voce è più alta perché il tempo comprende il ritardo del riconoscimento. I tempi
oltre 15 secondi non si contano.

La precisione in alto nella pagina considera invece tutte le risposte date.

Le statistiche stanno in questo browser, su questo dispositivo: non si sincronizzano e si perdono
se cancelli i dati del sito.

Come vengono giudicate e scelte le note è spiegato in [algoritmo.md](algoritmo.md).

## Se la voce non funziona

- **Chiede localhost o HTTPS:** i browser consentono il microfono solo lì. Vedi il README.
- **Il microfono è bloccato:** consenti l'accesso dall'icona accanto all'indirizzo.
- **Non si carica:** il primo uso richiede una connessione e spazio libero sufficiente. Le
  finestre anonime potrebbero non concedere lo spazio necessario.
- **Per capire cosa succede:** attiva «Mostra cosa sente il riconoscimento», sotto «Rispondi a voce».
  Vedi l'ipotesi del motore mentre parli e, per le ultime 8 frasi, cosa ha sentito e cosa ne ha
  fatto l'app: nota accettata (giusta o sbagliata, con quella attesa), «non è una nota», frase
  scartata dal motore (aveva ipotizzato una nota ma poi ha rinunciato) oppure frase ignorata e
  perché. Se c'è scritto «la» quando hai detto «do», sbaglia il motore; se c'è
  scritto «do» ma la risposta è stata contata diversamente, il problema è nell'app.
- **Capisce male:** parla chiaramente, in un ambiente silenzioso. Il motore conosce solo le sette
  note, quindi altre parole possono essere prese per una nota, e una nota capita per un'altra
  conta come errore.
