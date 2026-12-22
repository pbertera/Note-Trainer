/* Testi che cambiano durante l'uso. Quelli fissi sono in index.html. */
(function (root) {
  const NT = (root.NT = root.NT || {});
  NT.NAMES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  NT.text = {
    treble: 'Sol', bass: 'Fa', trebleClef: 'chiave di Sol', bassClef: 'chiave di Fa',
    prompt: 'Che nota è?', right: (n) => `Giusto, è ${n}`,
    wrong: (n, where, a) => `È ${n} (${where}), non ${a}`,
    timeUp: (n, where) => `Tempo scaduto: è ${n} (${where})`,
    timerError: (min, max) => `Scrivi un numero da ${min} a ${max}, oppure lascia vuoto.`,
    session: (ok, wrong, limit) => `Giuste: ${ok}${limit ? ` di ${limit}` : ''} · Errori: ${wrong}`,
    done: (ok) => `Sessione finita: ${ok} note giuste`,
    doneDetail: (wrong, accuracy, time) => `Errori: ${wrong} · Precisione: ${accuracy} · Tempo mediano: ${time}`,
    doneReview: 'Note sbagliate in questa sessione', times: (n) => (n === 1 ? '1 volta' : `${n} volte`),
    voice: {
      off: 'Rispondi a voce', loading: 'Annulla', listening: 'Ferma il microfono',
    },
    loading: 'Preparo la voce. La prima volta scarico circa 50 MB…',
    listening: 'In ascolto: di’ il nome della nota',
    notHeard: 'Non ho riconosciuto una nota, riprova',
    debug: {
      live: (text) => `Sta sentendo: «${text}»`,
      partial: ' (provvisoria)',
      right: (n) => `${n} ✓`,
      wrong: (n, expected) => `${n} ✕ attesa ${expected}`,
      notNote: 'non è una nota',
      dropped: (guess) => `scartata dal motore (aveva ipotizzato «${guess}» solo una volta)`,
      fromGuess: ' (ipotesi di una frase scartata dal motore)',
      ignoredIdle: 'ignorata: nessuna nota in attesa',
      ignoredAnswered: 'ignorata: risposta già data',
      ignoredUsed: 'ignorata: parole già usate per la nota precedente',
    },
    err: {
      address: 'Per usare la voce apri l’app da http://localhost o da un indirizzo HTTPS.',
      denied: 'Microfono bloccato. Consenti l’accesso nelle impostazioni del sito e riprova.',
      noMic: 'Nessun microfono disponibile. Collegane uno e riprova.',
      model: 'Non riesco a caricare il riconoscimento vocale. Controlla la connessione e lo spazio disponibile, poi riprova.',
      failed: 'Il riconoscimento vocale si è interrotto. Riprova, o rispondi con i tasti.',
    },
    answers: 'Risposte', accuracy: 'Precisione', time: 'Tempo mediano',
    empty: 'Ancora nessuna risposta. Fai qualche esercizio e qui vedrai quali note ripassare.',
    improve: 'Da migliorare', fine: 'Vanno bene',
    noImprove: 'Per ora nessuna nota da ripassare.',
    noFine: (n) => `Servono almeno ${n} risposte su una nota per valutarla.`,
    status: { bad: 'Da ripassare', slow: 'Giusta ma lenta', good: 'Va bene', few: 'Pochi dati', new: 'Mai proposta' },
    count: (n) => (n === 1 ? '1 risposta' : `${n} risposte`),
    few: 'Ancora pochi dati', fewHint: (n) => `Il numero indica le risposte date: ne servono ${n} per un giudizio.`,
    confused: (n) => `confusa con ${n}`,
    map: 'Mappa delle note', basis: 'Giudizi e precisione per nota si basano sulle ultime 20 risposte.',
    table: 'Tutti i dati', clef: 'Chiave', note: 'Nota', position: 'Posizione', verdict: 'Giudizio',
    reset: 'Azzera le statistiche', confirmReset: 'Azzerare tutte le statistiche? Non si può annullare.',
    place(pos) {
      const l = NT.core.ledgerCount(pos);
      if (l) return pos < 0 ? `${pos % 2 ? 'sotto il' : 'sul'} ${l}° taglio sotto` : `${pos % 2 ? 'sopra il' : 'sul'} ${l}° taglio sopra`;
      if (pos < 0) return 'sotto il rigo';
      if (pos > 8) return 'sopra il rigo';
      return pos % 2 ? `${(pos + 1) / 2}° spazio` : `${pos / 2 + 1}ª linea`;
    },
  };
})(globalThis);
