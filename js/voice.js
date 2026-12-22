/* Risposta a voce con Vosk (vendor/vosk): tutto avviene nel browser, l'audio non esce. */
(function (root) {
  const NT = (root.NT = root.NT || {});
  const WORDS = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
  // Il motore può restituire solo queste parole; le forme accentate sono voci a sé nel modello.
  const GRAMMAR = JSON.stringify([...WORDS, 'dò', 'sì', '[unk]']);
  // Prima di «do» il motore ipotizza spesso «la» per 1-2 blocchi audio (da circa 85 ms); le
  // ipotesi vere durano di norma 6 blocchi o più. Si aspetta che un'ipotesi resti uguale per 4.
  const STABLE = 4;
  // A volte il motore ipotizza una nota per pochi blocchi e poi chiude la frase vuota (la scarta).
  // In quel caso vale l'ultima ipotesi, se è comparsa almeno 2 volte: una sola può essere rumore.
  const GUESS_MIN = 2;
  const LIBRARY = 'vendor/vosk/vosk.js', MODEL = 'vendor/vosk/model-it.tar.gz';

  const tokenize = (text) =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);

  /* Interpreta i testi del motore. La stessa frase (id) arriva più volte, provvisoria e poi
     definitiva: si ricorda quante parole sono già state usate, così una parola non vale anche
     per la nota successiva. Un testo provvisorio è accettato solo se è stabile e dà la nota
     giusta; un errore si conta solo sul testo definitivo.
     Restituisce null (niente di nuovo) oppure { step }, con step null se non è una nota. */
  function createParser() {
    let current = null, used = 0, last = '', repeats = 0;
    return {
      parse({ id, text, final }, expected, accepting) {
        if (id !== current) { current = id; used = 0; last = ''; repeats = 0; }
        repeats = text === last ? repeats + 1 : 1;
        last = text;
        const words = tokenize(text);
        const fresh = words.slice(used);
        const consume = () => { used = Math.max(used, words.length); };
        if (!accepting) { consume(); return null; }
        if (!fresh.length) return null;
        const step = fresh.map((w) => WORDS.indexOf(w)).find((s) => s >= 0) ?? null;
        if (!final && (repeats < STABLE || step === null || step !== expected)) return null;
        consume();
        return { step };
      },
    };
  }

  function loadLibrary() {
    if (root.Vosk) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = LIBRARY; s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error('libreria non caricata')); };
      document.head.append(s);
    });
  }

  // Il modello resta in memoria dopo il primo uso. Non si usa Vosk.createModel perché
  // ignora gli errori: con un download fallito non terminerebbe mai.
  let modelPromise = null;
  function loadModel() {
    modelPromise ||= loadLibrary().then(() => new Promise((resolve, reject) => {
      const model = new root.Vosk.Model(new URL(MODEL, document.baseURI).href);
      model.addEventListener('load', (e) => (e.detail.result ? resolve(model) : reject(new Error('modello non valido'))));
      model.addEventListener('error', (e) => { model.terminate(); reject(new Error(e.detail.error)); });
    })).catch((e) => { modelPromise = null; throw e; });
    return modelPromise;
  }

  /* options: getContext() -> { expected, accepting }, onResult({ step }),
     onHeard({ text, final, result, accepting, guess, dropped }) facoltativo, per la diagnostica, onState('off' | 'loading' | 'listening', errore|null) */
  function createVoice(options) {
    let state = 'off', session = null;
    const set = (s, error = null) => { state = s; options.onState(s, error); };

    function release(s) {
      if (s.node) s.node.onaudioprocess = null;
      if (s.recognizer) s.recognizer.remove();
      if (s.stream) for (const track of s.stream.getTracks()) { track.onended = null; track.stop(); }
      if (s.ctx) s.ctx.close();
    }
    function stop(error = null) {
      const s = session;
      session = null;
      if (s) release(s);
      set('off', error);
    }

    async function start() {
      if (session) return;
      if (location.protocol === 'file:' || !navigator.mediaDevices) { set('off', 'address'); return; }
      const s = (session = {});
      set('loading');
      let failure = 'noMic';
      try {
        s.ctx = new AudioContext(); // subito, finché vale il tocco dell'utente (Safari)
        s.ctx.resume().catch(() => {}); // si verifica più sotto
        s.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        });
        // stop() può arrivare durante un'attesa: ciò che si ottiene dopo va rilasciato qui.
        if (session !== s) { for (const track of s.stream.getTracks()) track.stop(); return; }
        for (const track of s.stream.getTracks()) track.onended = () => { if (session === s) stop('noMic'); };
        failure = 'model';
        const model = await loadModel();
        if (session !== s) return;
        failure = 'failed';
        // Se il browser tiene l'audio sospeso non arriverebbe nulla: meglio dirlo subito.
        if (s.ctx.state !== 'running') await Promise.race([s.ctx.resume(), new Promise((r) => setTimeout(r, 1000))]);
        if (session !== s) return;
        if (s.ctx.state !== 'running') throw new Error(`audio ${s.ctx.state}`);
        s.recognizer = new model.KaldiRecognizer(s.ctx.sampleRate, GRAMMAR);
        const parser = createParser();
        let id = 0, guess = '', seen = 0; // ultima ipotesi non vuota della frase e quante volte è comparsa
        const handle = (text, final) => {
          if (session !== s) return;
          const dropped = final && !text && !!guess;
          if (dropped && seen >= GUESS_MIN) text = guess;
          const c = options.getContext();
          const r = parser.parse({ id, text, final }, c.expected, c.accepting);
          if (final) id++;
          // Una frase definitiva vuota dopo un'ipotesi significa che il motore l'ha scartata.
          if (options.onHeard && (text || dropped)) options.onHeard({ text, final, result: r, accepting: c.accepting, guess, dropped });
          // Le ipotesi vuote fra una e l'altra non interrompono il conteggio.
          if (!final && text) { seen = text === guess ? seen + 1 : 1; guess = text; }
          if (final) { guess = ''; seen = 0; }
          if (r) options.onResult(r);
        };
        s.recognizer.on('partialresult', (m) => handle(m.result.partial, false));
        s.recognizer.on('result', (m) => handle(m.result.text, true));
        s.recognizer.on('error', () => { if (session === s) stop('failed'); });
        s.node = s.ctx.createScriptProcessor(4096, 1, 1);
        s.node.onaudioprocess = (e) => s.recognizer.acceptWaveform(e.inputBuffer);
        s.ctx.createMediaStreamSource(s.stream).connect(s.node);
        s.node.connect(s.ctx.destination);
        set('listening');
      } catch (e) {
        if (session !== s) return;
        console.error(e);
        stop(e.name === 'NotAllowedError' ? 'denied' : failure);
      }
    }

    return { get state() { return state; }, start, stop };
  }

  NT.voice = { WORDS, STABLE, GUESS_MIN, tokenize, createParser, createVoice };
})(globalThis);
