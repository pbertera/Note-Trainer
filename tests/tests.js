/* Test senza dipendenze: unità (logica pura) e interfaccia (app vera in un iframe). */
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const eq = (a, b, msg = '') => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${msg} ottenuto ${x}, atteso ${y}`);
};
const ok = (v, msg) => { if (!v) throw new Error(msg || 'condizione falsa'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, msg, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(20)) if (fn()) return;
  throw new Error(`tempo scaduto: ${msg}`);
}
const { core, voice } = NT;
const base = core.cleanSettings(null);
const names = (clef, list) => list.map((p) => NT.NAMES[core.stepOf(clef, p)]).join(' ');

/* ---------- Note ---------- */
test('chiave di Sol: linee e spazi', () => {
  eq(names('treble', [0, 2, 4, 6, 8]), 'Mi Sol Si Re Fa');
  eq(names('treble', [1, 3, 5, 7]), 'Fa La Do Mi');
});
test('chiave di Fa: linee e spazi', () => {
  eq(names('bass', [0, 2, 4, 6, 8]), 'Sol Si Re Fa La');
  eq(names('bass', [1, 3, 5, 7]), 'La Do Mi Sol');
});
test('il Do centrale è sul primo taglio in entrambe le chiavi', () => {
  eq(names('treble', [-2]), 'Do'); eq(names('bass', [10]), 'Do');
});
test('numero di tagli addizionali', () => {
  eq([-5, -4, -3, -2, -1, 0, 8, 9, 10, 11, 12].map(core.ledgerCount), [2, 2, 1, 1, 0, 0, 0, 0, 1, 1, 2]);
});
test('le impostazioni determinano le note proposte', () => {
  const pool = (o) => core.buildPool({ ...base, ...o });
  eq(pool({}).length, 11);
  ok(pool({}).every((n) => n.clef === 'treble' && core.ledgerCount(n.pos) === 0));
  eq(pool({ clef: 'both' }).length, 22);
  for (const ledgers of [1, 2, 3, 4]) {
    const l = pool({ range: 'ledger', ledgers }).map((n) => core.ledgerCount(n.pos));
    eq([l.length, Math.min(...l), Math.max(...l)], [ledgers * 4, 1, ledgers]);
    eq(pool({ range: 'both', ledgers }).length, 11 + ledgers * 4);
  }
});
test('la stessa nota non esce due volte di fila', () => {
  const pool = core.buildPool(base);
  let last = null;
  for (let i = 0; i < 500; i++) {
    const n = core.pickNote(pool, {}, true, last);
    ok(!last || n.pos !== last.pos); last = n;
  }
});

/* ---------- Statistiche ---------- */
const note = { clef: 'treble', pos: 0, step: 2 };
const entry = (answers) => { const s = {}; for (const [a, ms, v] of answers) core.record(s, note, a, ms, v); return s; };
const status = (s) => core.analyse('treble:0', s['treble:0']).status;
const rep = (n, x) => Array(n).fill(x);
test('giudizio: pochi dati, bene, lenta, da ripassare', () => {
  eq(status({}), 'new');
  eq(status(entry(rep(2, [2, 1000]))), 'few');
  eq(status(entry(rep(3, [2, 1000]))), 'good');
  eq(status(entry(rep(5, [2, 3500]))), 'slow');
  eq(status(entry(rep(5, [2, 3500, true]))), 'good', 'la voce ha una soglia più alta');
  eq(status(entry([...rep(3, [2, 1000]), ...rep(2, [4, 1000])])), 'bad');
});
test('si tengono le ultime 20 risposte, quindi si può migliorare', () => {
  const s = entry([...rep(10, [3, 900]), ...rep(20, [2, 900])]);
  eq([s['treble:0'].n, s['treble:0'].ok, s['treble:0'].r.length, status(s)], [30, 20, 20, 'good']);
});
test('nota con cui ci si confonde e tempi troppo lunghi', () => {
  const s = entry([[4, 1000], [4, 1000], [1, 1000], [2, 60000], [2, 2000]]);
  const a = core.analyse('treble:0', s['treble:0']);
  eq([a.confusedWith, a.time, a.accuracy], [4, 2000, 0.4]);
});
test('riepilogo e mediana', () => {
  eq([core.median([]), core.median([3, 1, 2]), core.median([4, 1, 2, 3])], [null, 2, 2.5]);
  eq(core.summary(entry([[2, 1000], [2, 3000], [3, 9000]])), { n: 3, accuracy: 2 / 3, time: 2000 });
});
test('le note difficili hanno più peso', () => {
  const w = (s) => core.weight(note, s);
  ok(w(entry(rep(6, [4, 900]))) > w(entry(rep(6, [2, 5000]))));
  ok(w(entry(rep(6, [2, 5000]))) > w(entry(rep(6, [2, 900]))));
});
test('i dati salvati corrotti vengono scartati', () => {
  eq(core.cleanStats('x'), {}); eq(core.cleanStats({ 'treble:0': { n: 1 }, boh: {}, 'bass:99': { n: 1, ok: 1, r: [] } }), {});
  const good = entry([[2, 1000]]); eq(core.cleanStats(good), good);
  const bad = { 'treble:0': { n: 3, ok: 1, r: [{ a: 2.5, t: 100 }, { a: '3', t: 100 }, { a: true, t: 1 }, { a: 2, t: 'x' }, { a: 2, t: Infinity }, { a: 2, t: 5, v: 'sì' }] } };
  eq(core.cleanStats(bad), { 'treble:0': { n: 3, ok: 1, r: [{ a: 2, t: 5, v: false }] } });
  eq(core.cleanStats({ 'treble:0': { n: 1, ok: 2, r: [] } }), {}, 'più giuste che risposte');
  eq(core.cleanSettings({ clef: 'alto', ledgers: 3 }), { ...base, ledgers: 3 });
});

test('secondi per nota: virgola, punto, vuoto e valori non validi', () => {
  eq(['2,5', '2.5', ' 3 ', '', '0', '0,5', '60', '1,234'].map(core.parseTimer), [2.5, 2.5, 3, 0, 0, 0.5, 60, 1.23]);
  eq(['abc', '-1', '0,2', '61', '1,2,3', '1e1'].map(core.parseTimer), Array(6).fill(null));
  eq([core.cleanSettings({ timer: 2.5 }).timer, core.cleanSettings({ timer: 999 }).timer, core.cleanSettings({ timer: 'x' }).timer], [2.5, 0, 0]);
});
test('il tempo scaduto è un errore, ma non una confusione', () => {
  const s = entry([[2, 900], [null, null], [null, null]]);
  const a = core.analyse('treble:0', s['treble:0']);
  eq([a.status, a.total, a.confusedWith], ['bad', 3, null]); eq(core.cleanStats(s), s);
});

/* ---------- Voce ---------- */
const parse = (p, id, text, final, expected, accepting = true) => p.parse({ id, text, final }, expected, accepting);
// Ripete un testo provvisorio quanto basta perché sia considerato stabile.
const steady = (p, id, text, expected, accepting) => {
  for (let i = 1; i < voice.STABLE; i++) eq(parse(p, id, text, false, expected, accepting), null, 'troppo presto');
  return parse(p, id, text, false, expected, accepting);
};
test('parole riconosciute, con e senza accento', () => {
  const p = voice.createParser();
  eq(['dò', 're', 'mi', 'fa', 'sol', 'la', 'sì'].map((w, i) => parse(p, i, w, true, 0).step), [0, 1, 2, 3, 4, 5, 6]);
});
test('testo provvisorio: vale solo se giusto', () => {
  const p = voice.createParser();
  eq(steady(p, 0, 'mi', 0), null);
  eq(steady(p, 0, 'do', 0), { step: 0 });
});
test('un’ipotesi passeggera giusta non copre un errore', () => {
  const p = voice.createParser();
  eq(parse(p, 0, 'la', false, 5), null); eq(parse(p, 0, 'la', false, 5), null);
  eq(steady(p, 0, 'dò', 5), null);
  eq(parse(p, 0, 'dò', true, 5), { step: 0 });
});
test('una parola già usata non vale per la nota dopo', () => {
  const p = voice.createParser();
  steady(p, 0, 'do', 0);
  eq(parse(p, 0, 'do', true, 1), null);
  eq(parse(p, 1, 're', true, 1), { step: 1 });
  steady(p, 2, 'mi', 2);
  eq(steady(p, 2, 'mi fa', 3), { step: 3 }, 'due note senza pausa');
});
test('ciò che si dice durante la correzione è ignorato', () => {
  const p = voice.createParser();
  eq(parse(p, 0, 'do', false, 0, false), null);
  eq(parse(p, 0, 'do', true, 1), null);
});
test('testo definitivo: errori, silenzio e parole estranee', () => {
  const p = voice.createParser();
  eq(parse(p, 0, 'mi', true, 0), { step: 2 });
  eq(parse(p, 1, '', true, 0), null);
  eq(parse(p, 2, '[unk]', true, 0), { step: null });
  eq(parse(p, 3, '[unk] do', true, 0), { step: 0 });
});

/* ---------- Testi ---------- */
test('descrizione delle posizioni', () => {
  eq([-3, -2, -1, 0, 1, 8, 9, 10].map(NT.text.place), ['sotto il 1° taglio sotto', 'sul 1° taglio sotto', 'sotto il rigo', '1ª linea', '1° spazio', '5ª linea', 'sopra il rigo', 'sul 1° taglio sopra']);
});

/* ---------- Interfaccia ---------- */
if (location.protocol !== 'file:') {
  let frame, win, doc;
  const $ = (id) => doc.getElementById(id);
  const press = (step) => $('pad').children[step].click();
  const choose = (name, value) => doc.querySelector(`input[name=${name}][value=${value}]`).click();
  const open = () => new Promise((resolve) => {
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.onload = () => { win = frame.contentWindow; doc = win.document; resolve(); };
    frame.src = '../index.html?store=test';
    document.body.append(frame);
  });
  const fresh = async (start = true) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('notetrainer.test.')) localStorage.removeItem(k);
    await open();
    if (start) $('start').click();
  };
  const now = () => win.NT.app.state;

  test('UI: risposta giusta, poi nota nuova', async () => {
    await fresh();
    const first = now().note;
    press(first.step);
    ok($('feedback').textContent.startsWith('Giusto'));
    await until(() => now().phase === 'ask', 'nuova domanda');
    ok(now().note.pos !== first.pos); eq($('session').textContent, 'Giuste: 1 di 20 · Errori: 0');
  });
  test('UI: errore, correzione e protezione dal doppio tocco', async () => {
    await fresh();
    const right = now().note.step, bad = (right + 1) % 7;
    press(bad); press(bad);
    eq([now().phase, now().n], ['wrong', 1]);
    ok($('pad').children[right].classList.contains('right'));
    await wait(450); press(0);
    eq([now().phase, now().n], ['ask', 1]);
  });
  test('UI: il limite conta solo le note giuste, poi riepilogo e nuova sessione', async () => {
    await fresh();
    choose('limit', '"10"');
    win.setTimeout = (fn) => { win.skip = fn; return 0; }; // niente attese fra una nota e l'altra
    const reply = (step) => { press(step); win.skip(); };
    reply((now().note.step + 1) % 7); reply((now().note.step + 1) % 7);
    for (let i = 0; i < 9; i++) reply(now().note.step);
    eq([now().phase, now().ok, now().n, $('progress').value], ['ask', 9, 11, 9]);
    reply(now().note.step);
    eq([now().phase, $('question').hidden, $('done').hidden], ['done', true, false]);
    ok($('done-title').textContent.includes('10 note giuste')); ok($('done-detail').textContent.startsWith('Errori: 2 · Precisione: 83%'));
    ok($('done-review').textContent.includes('volt'));
    press(0); eq(now().n, 12, 'a sessione finita non si risponde');
    $('see-stats').click(); $('tab-practice').click();
    eq(now().phase, 'done', 'il riepilogo resta');
    $('again').click();
    eq([now().phase, now().ok, now().n, $('done').hidden], ['ask', 0, 0, true]);
    eq(core.summary(win.NT.app.stats).n, 12, 'le statistiche restano');
  });
  test('UI: cambio del limite durante la sessione e senza limite', async () => {
    await fresh();
    win.setTimeout = (fn) => { win.skip = fn; return 0; };
    for (let i = 0; i < 12; i++) { press(now().note.step); win.skip(); }
    eq(now().phase, 'ask');
    choose('limit', '"10"'); eq(now().phase, 'done');
    choose('limit', '"0"'); eq([now().phase, $('progress').hidden], ['done', true], 'a sessione finita si resta sul riepilogo');
    $('again').click(); eq(now().phase, 'ask');
    for (let i = 0; i < 12; i++) { press(now().note.step); win.skip(); }
    eq([now().phase, $('session').textContent], ['ask', 'Giuste: 12 · Errori: 0']);
  });
  test('UI: note con pochi dati e mai proposte sono distinte', async () => {
    const s = {};
    core.record(s, { clef: 'treble', pos: 0, step: 2 }, 2, 1000); core.record(s, { clef: 'treble', pos: 0, step: 2 }, 2, 1000);
    await fresh();
    localStorage.setItem('notetrainer.test.stats', JSON.stringify(s));
    await open(); $('tab-stats').click();
    eq([...doc.querySelectorAll('.map text.icon.few')].map((x) => x.textContent), ['2']);
    eq(doc.querySelectorAll('.map text.icon.new').length, 10);
    ok(/Ancora pochi dati.*Mi chiave di Sol.*2 risposte/s.test(doc.querySelector('.lists').textContent));
  });
  const setTimer = (text) => {
    $('timer').focus(); $('timer').value = text;
    $('timer').dispatchEvent(new win.Event('change', { bubbles: true })); $('timer').blur();
  };
  test('UI: tempo scaduto, risposta in tempo e tempo che torna libero', async () => {
    await fresh();
    setTimer('0,5');
    eq([win.NT.app.settings.timer, $('timer').value, $('countdown').children.length], [0.5, '0,5', 1]);
    await until(() => now().phase === 'wrong', 'tempo scaduto', 1500);
    ok($('feedback').textContent.startsWith('Tempo scaduto')); eq([now().ok, now().n], [0, 1]);
    await wait(450); press(0); eq(now().phase, 'ask');
    press(now().note.step); await wait(600);
    eq([now().ok, now().n], [1, 2], 'il tempo della nota risposta non scade');
    setTimer(''); await wait(700);
    eq([now().phase, now().n, $('countdown').children.length], ['ask', 2, 0]);
  });
  test('UI: secondi non validi e scrittura nel campo', async () => {
    await fresh();
    const before = now().note;
    setTimer('2,5'); setTimer('abc');
    eq(now().note, before, 'la nota non cambia');
    eq(win.NT.app.settings.timer, 2.5); ok($('timer-error').textContent.startsWith('Scrivi un numero'));
    $('timer').dispatchEvent(new win.KeyboardEvent('keydown', { key: '3', bubbles: true }));
    eq(now().n, 0, 'le cifre nel campo non sono risposte');
    setTimer('3'); eq([win.NT.app.settings.timer, $('timer-error').textContent], [3, '']);
  });
  test('UI: inizio, pausa e ripresa', async () => {
    await fresh(false);
    const views = () => ['ready', 'question', 'paused', 'done'].filter((id) => !$(id).hidden);
    eq([now().phase, views()], ['ready', ['ready']]);
    setTimer('0,5'); await wait(600); press(0);
    eq(now().n, 0, 'prima di iniziare non succede nulla');
    $('start').click(); eq([now().phase, views()], ['ask', ['question']]);
    $('pause').click(); await wait(600); press(0);
    eq([now().phase, now().n, views()], ['paused', 0, ['paused']], 'in pausa il tempo è fermo');
    $('resume').click(); eq([now().phase, $('countdown').children.length], ['ask', 1]);
    press(now().note.step); $('pause').click(); await wait(600);
    eq([now().phase, now().ok], ['paused', 1], 'pausa durante la correzione');
    $('resume').click(); $('tab-stats').click(); $('tab-practice').click();
    eq([now().phase, now().ok], ['paused', 1], 'le statistiche mettono in pausa');
  });
  test('UI: ricominciare azzera la sessione ma non le statistiche', async () => {
    await fresh();
    win.setTimeout = (fn) => { win.skip = fn; return 0; };
    press(now().note.step); win.skip(); press((now().note.step + 1) % 7); win.skip();
    $('restart').click();
    eq([now().phase, now().ok, now().n, $('session').textContent], ['ask', 0, 0, 'Giuste: 0 di 20 · Errori: 0']);
    press(now().note.step); win.skip(); $('pause').click(); $('restart-paused').click();
    eq([now().phase, now().ok, now().n], ['ask', 0, 0]);
    eq(core.summary(win.NT.app.stats).n, 3);
  });
  test('UI: molti tempi scaduti di fila non fermano la sessione', async () => {
    await fresh();
    win.setTimeout = (fn) => { win.skip = fn; return 0; };
    setTimer('1');
    for (let i = 0; i < 6; i++) { win.skip(); win.skip(); }
    eq([now().phase, now().n], ['ask', 6]);
  });
  test('UI: tastiera', async () => {
    await fresh();
    doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: String(now().note.step + 1), bubbles: true }));
    eq(now().phase, 'right');
  });
  test('UI: impostazioni e statistiche restano dopo il ricaricamento', async () => {
    await fresh();
    choose('clef', 'bass'); choose('range', 'ledger');
    ok(now().pool.every((n) => n.clef === 'bass' && core.ledgerCount(n.pos) > 0));
    press(now().note.step);
    await open();
    eq([win.NT.app.settings.clef, win.NT.app.settings.range], ['bass', 'ledger']);
    eq(core.summary(win.NT.app.stats).n, 1);
  });
  test('UI: le impostazioni della versione bilingue non danno problemi', async () => {
    await fresh();
    localStorage.setItem('notetrainer.test.settings', '{"lang":"en","names":"letters","clef":"bass"}');
    await open();
    eq(win.NT.app.settings, { ...base, clef: 'bass' });
    eq($('pad').textContent.replace(/\d/g, ''), 'DoReMiFaSolLaSi');
  });
  test('UI: statistiche e azzeramento', async () => {
    const s = {};
    for (let i = 0; i < 6; i++) {
      core.record(s, { clef: 'treble', pos: 0, step: 2 }, 4, 1000);
      core.record(s, { clef: 'treble', pos: 2, step: 4 }, 4, 1000);
    }
    await fresh();
    localStorage.setItem('notetrainer.test.stats', JSON.stringify(s));
    await open();
    $('tab-stats').click();
    const lists = doc.querySelectorAll('.lists section');
    ok(/Mi chiave di Sol, 1ª linea.*confusa con Sol/s.test(lists[0].textContent), lists[0].textContent);
    ok(lists[1].textContent.includes('2ª linea'));
    win.confirm = () => true; $('reset').click();
    ok(doc.querySelector('.empty')); eq(localStorage.getItem('notetrainer.test.stats'), '{}');
  });
  test('UI: niente scorrimento orizzontale a 320 px', async () => {
    await fresh(); frame.style.width = '320px';
    ok(doc.documentElement.scrollWidth <= win.innerWidth, `${doc.documentElement.scrollWidth}px`);
  });

  // Motore e microfono finti. outcome: evento con cui il modello risponde al caricamento.
  function fakeVoice(outcome = ['load', { result: true }]) {
    const fake = { emit: (event, result) => fake.handlers[event]({ result }) };
    win.Vosk = { Model: class extends win.EventTarget {
      constructor() {
        super();
        setTimeout(() => this.dispatchEvent(new win.CustomEvent(outcome[0], { detail: outcome[1] })), 20);
      }
      terminate() {}
      KaldiRecognizer = class {
        constructor(rate, grammar) { fake.grammar = grammar; fake.handlers = {}; }
        on(event, fn) { fake.handlers[event] = fn; }
        acceptWaveform() {}
        remove() { fake.removed = true; }
      };
    } };
    const stream = new win.AudioContext().createMediaStreamDestination().stream;
    fake.track = stream.getTracks()[0];
    win.navigator.mediaDevices.getUserMedia = async () => stream;
    return fake;
  }
  const pressed = () => $('voice').getAttribute('aria-pressed');
  const listening = () => until(() => $('voice-status').textContent.startsWith('In ascolto'), 'ascolto');

  test('UI: voce con motore simulato', async () => {
    await fresh();
    const fake = fakeVoice();
    $('voice').click();
    ok($('voice-status').textContent.startsWith('Preparo')); await listening();
    eq(JSON.parse(fake.grammar), ['do', 're', 'mi', 'fa', 'sol', 'la', 'si', 'dò', 'sì', '[unk]']);
    fake.emit('result', { text: '[unk]' });
    eq([now().phase, now().n], ['ask', 0]); ok($('voice-status').textContent.startsWith('Non ho riconosciuto'));
    for (let i = 0; i < voice.STABLE; i++) fake.emit('partialresult', { partial: voice.WORDS[now().note.step] });
    eq(now().phase, 'right');
    eq(Object.values(win.NT.app.stats)[0].r[0].v, true);
    fake.emit('result', { text: voice.WORDS[now().note.step] });
    await until(() => now().phase === 'ask', 'nuova domanda');
    fake.emit('result', { text: voice.WORDS[(now().note.step + 1) % 7] });
    eq([now().phase, now().n], ['wrong', 2]);
    $('voice').click();
    eq([pressed(), fake.removed, fake.track.readyState], ['false', true, 'ended'], 'microfono rilasciato');
  });
  test('UI: timer con la voce: fermo al caricamento, margine per il riconoscimento', async () => {
    await fresh();
    setTimer('0,5');
    const fake = fakeVoice();
    $('voice').click(); eq($('countdown').children.length, 0);
    await listening(); eq($('countdown').children.length, 1);
    await wait(900); eq(now().phase, 'ask', 'margine');
    fake.emit('result', { text: voice.WORDS[now().note.step] });
    eq([now().phase, now().ok], ['right', 1]);
    $('pause').click(); eq([pressed(), fake.track.readyState], ['false', 'ended'], 'in pausa il microfono è spento');
    fakeVoice(); $('resume').click(); await listening(); $('voice').click();
  });
  test('UI: voce accesa prima di iniziare e spenta durante la pausa', async () => {
    await fresh(false);
    let fake = fakeVoice();
    $('voice').click(); await listening();
    fake.emit('result', { text: 'do' }); eq([now().phase, now().n], ['ready', 0], 'prima di iniziare non si risponde');
    $('start').click();
    fake.emit('result', { text: voice.WORDS[now().note.step] }); eq(now().ok, 1);
    $('pause').click(); eq(pressed(), 'false');
    fake = fakeVoice(); $('voice').click(); await listening(); $('voice').click();
    $('resume').click(); await wait(50);
    eq([now().phase, pressed()], ['ask', 'false'], 'spenta in pausa, resta spenta');
  });
  test('UI: accendere la voce durante la correzione non blocca l’esercizio', async () => {
    await fresh();
    fakeVoice();
    press(now().note.step); $('voice').click();
    await until(() => now().phase === 'ask', 'nuova nota dopo una risposta giusta', 2000);
    $('voice').click(); fakeVoice();
    press((now().note.step + 1) % 7); $('voice').click();
    await until(() => now().phase === 'ask', 'nuova nota dopo un errore', 4000);
    $('voice').click();
  });
  test('UI: il caricamento della voce non fa partire il timer mentre si scrive', async () => {
    await fresh();
    setTimer('0,5');
    fakeVoice(); $('voice').click();
    $('timer').focus(); await listening();
    eq($('countdown').children.length, 0); await wait(700);
    eq([now().phase, now().n], ['ask', 0], 'nessun tempo scaduto');
    $('timer').blur(); eq($('countdown').children.length, 1);
    $('voice').click();
  });
  test('UI: azzerare le statistiche spegne il microfono', async () => {
    await fresh(false);
    const s = {}; core.record(s, { clef: 'treble', pos: 0, step: 2 }, 2, 1000);
    localStorage.setItem('notetrainer.test.stats', JSON.stringify(s)); await open();
    const fake = fakeVoice(); $('voice').click(); await listening();
    $('tab-stats').click(); win.confirm = () => true; $('reset').click();
    eq([pressed(), fake.track.readyState], ['false', 'ended']);
  });
  test('UI: audio sospeso dal browser', async () => {
    await fresh();
    fakeVoice();
    const Real = win.AudioContext;
    win.AudioContext = class extends Real { get state() { return 'suspended'; } resume() { return Promise.reject(new Error('no')); } };
    $('voice').click();
    await until(() => $('voice-status').textContent.startsWith('Il riconoscimento vocale si è interrotto'), 'errore audio', 3000);
    win.AudioContext = Real;
  });
  test('UI: diagnostica della voce', async () => {
    await fresh(false);
    eq($('voice-debug').hidden, true);
    doc.querySelector('input[name=debugVoice]').click();
    eq([$('voice-debug').hidden, win.NT.app.settings.debugVoice], [false, true]);
    const fake = fakeVoice(); $('voice').click(); await listening();
    fake.emit('result', { text: 'do' });
    eq($('voice-heard').textContent, '«do» → ignorata: nessuna nota in attesa');
    $('start').click();
    const right = voice.WORDS[now().note.step], other = (now().note.step + 1) % 7;
    fake.emit('partialresult', { partial: 'la' });
    eq($('voice-live').textContent, 'Sta sentendo: «la»');
    fake.emit('result', { text: '' });
    eq($('voice-heard').firstChild.textContent, '«» → scartata dal motore (aveva ipotizzato «la» solo una volta)');
    eq(now().n, 0, 'un’ipotesi vista una volta sola non vale');
    fake.emit('result', { text: '[unk]' });
    eq($('voice-heard').firstChild.textContent, '«[unk]» → non è una nota'); eq($('voice-live').textContent, '');
    fake.emit('result', { text: voice.WORDS[other] });
    ok($('voice-heard').firstChild.textContent.includes(`${NT.NAMES[other]} ✕ attesa ${NT.NAMES[now().note.step]}`), $('voice-heard').firstChild.textContent);
    await wait(2600);
    for (let i = 0; i < voice.STABLE; i++) fake.emit('partialresult', { partial: voice.WORDS[now().note.step] });
    ok($('voice-heard').firstChild.textContent.endsWith(`(provvisoria) → ${NT.NAMES[now().note.step]} ✓`), $('voice-heard').firstChild.textContent);
    $('voice').click();
  });
  test('UI: frase scartata dal motore: vale l’ultima ipotesi ripetuta', async () => {
    await fresh();
    doc.querySelector('input[name=debugVoice]').click();
    const fake = fakeVoice(); $('voice').click(); await listening();
    const word = voice.WORDS[now().note.step];
    for (let i = 0; i < voice.GUESS_MIN; i++) { fake.emit('partialresult', { partial: word }); fake.emit('partialresult', { partial: '' }); }
    eq(now().phase, 'ask', 'troppo poche ripetizioni per accettarla come provvisoria');
    fake.emit('result', { text: '' });
    eq([now().phase, now().ok], ['right', 1]);
    ok($('voice-heard').firstChild.textContent.startsWith(`«${word}» (ipotesi di una frase scartata dal motore) → `), $('voice-heard').firstChild.textContent);
    await until(() => now().phase === 'ask', 'nuova nota');
    const other = voice.WORDS[(now().note.step + 1) % 7];
    fake.emit('partialresult', { partial: other }); fake.emit('partialresult', { partial: other }); fake.emit('result', { text: '' });
    eq([now().phase, now().ok, now().n], ['wrong', 1, 2], 'anche un’ipotesi sbagliata conta');
    $('voice').click();
  });
  test('UI: voce annullata durante il caricamento', async () => {
    await fresh();
    const fake = fakeVoice();
    $('voice').click(); $('voice').click();
    await wait(100);
    eq([pressed(), fake.track.readyState, fake.grammar], ['false', 'ended', undefined]);
  });
  test('UI: errori di modello e microfono, poi nuovo tentativo', async () => {
    await fresh();
    const fake = fakeVoice(['error', { error: 'HTTP 404' }]);
    $('voice').click();
    await until(() => $('voice-status').textContent.startsWith('Non riesco a caricare'), 'errore del modello');
    eq([pressed(), fake.track.readyState], ['false', 'ended']);
    fakeVoice(); $('voice').click(); await listening(); $('voice').click();
    win.navigator.mediaDevices.getUserMedia = async () => { throw new win.DOMException('no', 'NotAllowedError'); };
    $('voice').click();
    await until(() => $('voice-status').textContent.startsWith('Microfono bloccato'), 'permesso negato');
  });
  // Serve l'audio automatico, che run.py abilita: aprendo la pagina a mano si salta.
  if (new URLSearchParams(location.search).has('report')) {
    test('UI: Vosk vero con voce sintetica', async () => {
      await fresh();
      const ctx = new AudioContext(), mic = ctx.createMediaStreamDestination();
      win.navigator.mediaDevices.getUserMedia = async () => mic.stream;
      doc.querySelector('input[name=debugVoice]').click(); // registro di ciò che sente, utile se fallisce
      // Registro grezzo degli eventi del motore (ripetizioni compresse), riportato se il test fallisce.
      const raw = [];
      await new Promise((r) => { const el = doc.createElement('script'); el.src = 'vendor/vosk/vosk.js'; el.onload = r; doc.head.append(el); });
      const Base = win.Vosk.Model;
      win.Vosk.Model = class extends Base {
        get KaldiRecognizer() {
          const K = super.KaldiRecognizer;
          return class extends K {
            constructor(...args) {
              super(...args);
              const add = (x) => { const l = raw.at(-1); if (l && l[0] === x) l[1]++; else raw.push([x, 1]); };
              this.on('partialresult', (m) => add(`p:${m.result.partial}`));
              this.on('result', (m) => add(`F:${m.result.text}`));
            }
          };
        }
      };
      $('voice').click();
      await until(() => $('voice-status').textContent.startsWith('In ascolto'), 'caricamento del modello', 45000);
      for (let i = 1; i <= 3; i++) {
        await until(() => now().phase === 'ask', 'nuova domanda');
        await wait(700); // una persona deve prima leggere la nota
        const buffer = await ctx.decodeAudioData(await (await fetch(`audio/${voice.WORDS[now().note.step]}.wav`)).arrayBuffer());
        // A volte il motore non sente una parola isolata: la si ripete, come farebbe una persona.
        for (let attempt = 0; attempt < 4 && now().n < i; attempt++) {
          const src = ctx.createBufferSource();
          src.buffer = buffer; src.connect(mic); src.start();
          await until(() => now().n === i, '', 4000).catch(() => {});
        }
        eq(now().n, i, `risposte a voce (nota ${voice.WORDS[now().note.step]}; sentito: ${[...$('voice-heard').children].map((li) => li.textContent).join(' | ') || 'nulla'}; ${$('voice-live').textContent}; eventi: ${raw.slice(-14).map(([x, n]) => (n > 1 ? `${x}×${n}` : x)).join(' ')})`);
        eq(now().ok, i, 'note giuste');
      }
      $('voice').click();
    });
  }
}

(async () => {
  const lines = [];
  let failed = 0;
  for (const { name, fn } of tests) {
    let error = null;
    try { await fn(); } catch (e) { error = e; failed++; }
    const text = error ? `FALLITO  ${name}: ${error.message}` : `ok       ${name}`;
    lines.push(text);
    const li = document.createElement('li');
    li.textContent = text; if (error) li.className = 'fail';
    document.getElementById('out').append(li);
  }
  const skipped = location.protocol === 'file:' ? ' (test di interfaccia saltati: servono via http)' : '';
  const total = `${tests.length - failed} superati, ${failed} falliti${skipped}`;
  document.getElementById('total').textContent = total;
  if (new URLSearchParams(location.search).has('report')) {
    fetch('/__report', { method: 'POST', body: JSON.stringify({ failed, text: [...lines, '', total].join('\n') }) });
  }
})();
