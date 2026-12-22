/* Logica pura: note, scelta della domanda, statistiche. Nessun accesso al DOM.

   Posizione (pos): 0 = prima linea in basso, 1 = primo spazio, ... 8 = quinta linea.
   Nota (step): 0 = Do ... 6 = Si. L'ottava non conta nella risposta. */
(function (root) {
  const NT = (root.NT = root.NT || {});

  // Altezza diatonica (ottava * 7 + step) della prima linea: Mi4 e Sol2.
  const BOTTOM_LINE = { treble: 30, bass: 18 };
  const HISTORY = 20; // risposte recenti conservate per ogni nota
  const MIN_ANSWERS = 3; // sotto questa soglia non si dà un giudizio
  const GOOD_ACCURACY = 0.8;
  const SLOW_MS = { tap: 3000, voice: 4000 }; // la voce include il ritardo del riconoscimento
  const MAX_TIMED_MS = 15000; // oltre: distrazione, il tempo non si registra

  const DEFAULTS = {
    clef: 'treble', range: 'staff', ledgers: 2, adaptive: true, limit: 20, debugVoice: false,
    timer: 0, // secondi per nota, 0 = senza timer
  };
  const ALLOWED = {
    clef: ['treble', 'bass', 'both'],
    range: ['staff', 'both', 'ledger'], ledgers: [1, 2, 3, 4], adaptive: [true, false], debugVoice: [true, false],
    limit: [0, 10, 20, 50], // note giuste per sessione, 0 = senza limite
  };

  const stepOf = (clef, pos) => (BOTTOM_LINE[clef] + pos) % 7;
  const keyOf = (n) => `${n.clef}:${n.pos}`;
  function parseKey(key) {
    const [clef, pos] = key.split(':');
    return { clef, pos: Number(pos), step: stepOf(clef, Number(pos)) };
  }

  // Le note appena sotto (-1) e appena sopra (9) il rigo non hanno tagli.
  function ledgerCount(pos) {
    if (pos < 0) return Math.floor(-pos / 2);
    if (pos > 8) return Math.floor((pos - 8) / 2);
    return 0;
  }

  function buildPool(s) {
    const clefs = s.clef === 'both' ? ['treble', 'bass'] : [s.clef];
    const max = s.range === 'staff' ? 0 : s.ledgers;
    const pool = [];
    for (const clef of clefs) {
      for (let pos = -2 * max - 1; pos <= 9 + 2 * max; pos++) {
        if (s.range === 'ledger' && ledgerCount(pos) === 0) continue;
        pool.push({ clef, pos, step: stepOf(clef, pos) });
      }
    }
    return pool;
  }

  function median(values) {
    if (!values.length) return null;
    const v = [...values].sort((a, b) => a - b);
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  /* stats: { "treble:3": { n, ok, r: [{ a: step risposto (null = tempo scaduto), t: ms|null, v: a voce }] } } */
  function record(stats, note, answer, ms, voice) {
    const key = keyOf(note);
    const e = stats[key] || (stats[key] = { n: 0, ok: 0, r: [] });
    e.n++;
    if (answer === note.step) e.ok++;
    e.r.push({ a: answer, t: ms !== null && ms <= MAX_TIMED_MS ? Math.round(ms) : null, v: !!voice });
    if (e.r.length > HISTORY) e.r.shift();
  }

  function analyse(key, entry) {
    const note = parseKey(key);
    const r = entry ? entry.r : [];
    const right = r.filter((x) => x.a === note.step);
    const timed = right.filter((x) => x.t !== null);
    const slow = timed.filter((x) => x.t > SLOW_MS[x.v ? 'voice' : 'tap']).length;
    const accuracy = r.length ? right.length / r.length : null;
    const wrong = {};
    for (const x of r) if (x.a !== null && x.a !== note.step) wrong[x.a] = (wrong[x.a] || 0) + 1;
    const top = Object.entries(wrong).sort((a, b) => b[1] - a[1])[0];
    let status = 'good';
    if (!r.length) status = 'new';
    else if (r.length < MIN_ANSWERS) status = 'few';
    else if (accuracy < GOOD_ACCURACY) status = 'bad';
    else if (slow > timed.length / 2) status = 'slow';
    return {
      key, note, status, accuracy, recent: r.length, total: entry ? entry.n : 0,
      time: median(timed.map((x) => x.t)), confusedWith: top ? Number(top[0]) : null,
    };
  }

  function summary(stats) {
    let n = 0, ok = 0;
    const times = [];
    for (const [key, e] of Object.entries(stats)) {
      n += e.n; ok += e.ok;
      const step = parseKey(key).step;
      for (const x of e.r) if (x.a === step && x.t !== null) times.push(x.t);
    }
    return { n, accuracy: n ? ok / n : null, time: median(times) };
  }

  function weight(note, stats) {
    const a = analyse(keyOf(note), stats[keyOf(note)]);
    if (a.recent < MIN_ANSWERS) return 3; // prima si raccolgono dati su tutte
    return 1 + 6 * (1 - a.accuracy) + (a.status === 'slow' ? 1.5 : 0);
  }

  function pickNote(pool, stats, adaptive, last, random = Math.random) {
    const choices = pool.filter((n) => !last || keyOf(n) !== keyOf(last));
    const weights = choices.map((n) => (adaptive ? weight(n, stats) : 1));
    let x = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < choices.length; i++) if ((x -= weights[i]) < 0) return choices[i];
    return choices[choices.length - 1];
  }

  // Secondi per nota scritti dall'utente, con virgola o punto. Restituisce null se non validi.
  const TIMER_MIN = 0.5, TIMER_MAX = 60;
  const validTimer = (n) => n === 0 || (n >= TIMER_MIN && n <= TIMER_MAX);
  function parseTimer(text) {
    const s = text.trim().replace(',', '.');
    if (s === '') return 0;
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const n = Math.round(Number(s) * 100) / 100;
    return validTimer(n) ? n : null;
  }

  // I dati salvati possono essere corrotti: si tiene solo ciò che è valido.
  function cleanSettings(raw) {
    const out = { ...DEFAULTS };
    for (const k of Object.keys(ALLOWED)) if (raw && ALLOWED[k].includes(raw[k])) out[k] = raw[k];
    if (raw && typeof raw.timer === 'number' && validTimer(raw.timer)) out.timer = raw.timer;
    return out;
  }
  function cleanStats(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [key, e] of Object.entries(raw)) {
      if (!/^(treble|bass):-?\d+$/.test(key)) continue;
      const pos = parseKey(key).pos;
      if (pos < -9 || pos > 17) continue;
      if (!e || !Number.isInteger(e.n) || !Number.isInteger(e.ok) || !Array.isArray(e.r)) continue;
      if (e.n < 0 || e.ok < 0 || e.ok > e.n) continue;
      const r = e.r.filter((x) => x && (x.a === null || (Number.isInteger(x.a) && x.a >= 0 && x.a <= 6))
        && (x.t === null || (Number.isFinite(x.t) && x.t >= 0))).slice(-HISTORY)
        .map((x) => ({ a: x.a, t: x.t, v: x.v === true }));
      out[key] = { n: e.n, ok: e.ok, r };
    }
    return out;
  }

  NT.core = {
    stepOf, keyOf, parseKey, ledgerCount, buildPool, median, record, analyse, summary,
    weight, pickNote, parseTimer, TIMER_MIN, TIMER_MAX, cleanSettings, cleanStats, HISTORY, MIN_ANSWERS,
  };
})(globalThis);
