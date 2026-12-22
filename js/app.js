/* Interfaccia: collega logica, voce, disegno e memoria del browser. */
(function (root) {
  const NT = root.NT;
  const { core, staff, text: t } = NT;
  const $ = (id) => document.getElementById(id);
  const RIGHT_MS = 450, WRONG_MS = 2500, GUARD_MS = 400;
  const VOICE_GRACE_MS = 1500; // il motore vocale risponde in ritardo rispetto a chi parla
  const ICONS = { bad: '✕', slow: '◷', good: '✓', new: '–' };
  // Con pochi dati si mostra quante risposte ci sono già.
  const icon = (a) => (a.status === 'few' ? a.recent : ICONS[a.status]);

  // ?store=nome usa un archivio separato (serve ai test).
  const prefix = `notetrainer.${new URLSearchParams(location.search).get('store') || 'v1'}.`;
  let storageOk = true;
  function load(name) {
    try { return JSON.parse(localStorage.getItem(prefix + name)); } catch { return null; }
  }
  function save(name, value) {
    try { localStorage.setItem(prefix + name, JSON.stringify(value)); storageOk = true; } catch { storageOk = false; }
    $('storage-warning').hidden = storageOk;
  }

  const settings = core.cleanSettings(load('settings'));
  let stats = core.cleanStats(load('stats'));

  const state = {
    note: null, pool: [], phase: 'ready', answer: null, askedAt: 0, answeredAt: 0, timed: true,
    ok: 0, n: 0, log: [], resumeVoice: false, heard: [], hearing: '', view: 'practice', voiceError: null, notHeard: false,
  };
  let timer = 0; // conto alla rovescia della nota
  let advance = 0; // passaggio alla nota successiva dopo la correzione

  const noteName = (step) => NT.NAMES[step];
  const pct = (v) => (v === null ? '–' : `${Math.round(v * 100)}%`);
  const secs = (ms) => (ms === null ? '–' : `${(ms / 1000).toLocaleString('it', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`);

  /* ---------- Esercizio ---------- */
  /* Fasi: ready (da iniziare), ask, right, wrong, paused, done. */
  const running = () => ['ask', 'right', 'wrong'].includes(state.phase);
  // Il limite conta solo le risposte giuste.
  const limitReached = () => settings.limit > 0 && state.ok >= settings.limit;
  function next() {
    if (limitReached()) finish(); else ask();
  }

  // Inizio, ripresa o nuova sessione: il microfono torna com'era prima della pausa.
  function begin() {
    next();
    if (state.resumeVoice && state.phase === 'ask') voice.start();
  }

  function halt(phase) {
    stopCountdown();
    clearTimeout(advance);
    state.phase = phase;
    state.resumeVoice = voice.state !== 'off';
    if (state.resumeVoice) voice.stop();
  }

  // Azzera i conteggi della sessione e riparte; le risposte già date restano nelle statistiche.
  function restart() {
    const wasRunning = running();
    resetSession();
    if (wasRunning) ask(); else begin();
  }

  // La nota in corso non viene registrata; alla ripresa ne esce una nuova.
  function pause() {
    if (!running()) return;
    halt('paused');
    renderSession();
    $('resume').focus();
  }

  function stopCountdown() {
    clearTimeout(timer);
    $('countdown').replaceChildren();
  }

  function startCountdown() {
    stopCountdown();
    state.askedAt = performance.now();
    if (!settings.timer || voice.state === 'loading' || document.activeElement === $('timer')) return;
    const bar = document.createElement('span');
    bar.style.animationDuration = `${settings.timer}s`;
    $('countdown').append(bar);
    timer = setTimeout(() => {
      if (voice.state === 'listening') timer = setTimeout(timeUp, VOICE_GRACE_MS); else timeUp();
    }, settings.timer * 1000);
  }

  function timeUp() {
    if (state.phase === 'ask') settle(null, null, false);
  }

  function resetSession() { state.ok = state.n = 0; state.log = []; }

  function finish() {
    halt('done');
    const times = state.log.filter((x) => x.ok && x.ms !== null).map((x) => x.ms);
    const wrong = new Map();
    for (const x of state.log) if (!x.ok) wrong.set(core.keyOf(x.note), (wrong.get(core.keyOf(x.note)) || 0) + 1);
    $('done-title').textContent = t.done(state.ok);
    $('done-detail').textContent = t.doneDetail(state.n - state.ok, pct(state.n ? state.ok / state.n : null), secs(core.median(times)));
    $('done-review').innerHTML = wrong.size ? `<h3>${t.doneReview}</h3><ul>${[...wrong].sort((a, b) => b[1] - a[1]).map(([key, n]) => {
      const note = core.parseKey(key);
      return `<li><span><b>${noteName(note.step)}</b> ${t[note.clef + 'Clef']}, ${t.place(note.pos)}<small>${t.times(n)}</small></span></li>`;
    }).join('')}</ul>` : '';
    renderSession();
    $('again').focus();
  }

  function renderSession() {
    const { phase } = state;
    $('question').hidden = !running(); $('ready').hidden = phase !== 'ready';
    $('done').hidden = phase !== 'done'; $('paused').hidden = phase !== 'paused';
    $('session').textContent = t.session(state.ok, state.n - state.ok, settings.limit);
    $('progress').hidden = !settings.limit;
    $('progress').max = settings.limit || 1;
    $('progress').value = state.ok;
  }

  function ask() {
    clearTimeout(advance);
    state.pool = core.buildPool(settings);
    state.note = core.pickNote(state.pool, stats, settings.adaptive, state.note);
    state.phase = 'ask'; state.answer = null; state.notHeard = false;
    state.timed = true;
    renderQuestion();
    startCountdown();
  }

  function answer(step, voice = false) {
    if (state.phase !== 'ask') return;
    settle(step, state.timed ? performance.now() - state.askedAt : null, voice);
  }

  // step null = tempo scaduto
  function settle(step, ms, voice) {
    clearTimeout(timer);
    const ok = step === state.note.step;
    core.record(stats, state.note, step, ms, voice);
    state.log.push({ note: state.note, ok, ms });
    save('stats', stats);
    state.phase = ok ? 'right' : 'wrong';
    state.answer = step; state.answeredAt = performance.now();
    state.n++; if (ok) state.ok++;
    renderQuestion();
    if (step !== null) stopCountdown();
    advance = setTimeout(next, ok ? RIGHT_MS : WRONG_MS);
  }

  // Dopo un errore un tocco fa proseguire, ma non se è un doppio tocco involontario.
  function press(step) {
    if (state.phase === 'ask') answer(step);
    else if (state.phase === 'wrong' && performance.now() - state.answeredAt > GUARD_MS) next();
  }

  function renderQuestion() {
    const { note, phase } = state;
    $('staff').innerHTML = staff.question(note, state.pool.map((n) => n.pos), phase === 'ask' ? '' : phase);
    $('staff').setAttribute('aria-label', `${t[note.clef + 'Clef']}, ${t.place(note.pos)}`);
    const fb = $('feedback');
    fb.className = phase;
    fb.textContent = phase === 'ask' ? t.prompt
      : phase === 'right' ? t.right(noteName(note.step))
        : state.answer === null ? t.timeUp(noteName(note.step), t.place(note.pos))
          : t.wrong(noteName(note.step), t.place(note.pos), noteName(state.answer));
    for (const b of $('pad').children) {
      const step = Number(b.dataset.step);
      b.className = phase === 'ask' ? '' : step === note.step ? 'right' : step === state.answer ? 'wrong' : '';
    }
    renderSession();
    renderVoice();
  }

  /* ---------- Voce ---------- */
  const voice = NT.voice.createVoice({
    getContext: () => ({
      expected: state.note ? state.note.step : null, // nessuna nota prima di iniziare
      accepting: state.phase === 'ask' && state.view === 'practice',
    }),
    onHeard(h) {
      if (!settings.debugVoice) return;
      const d = t.debug;
      // Le ipotesi provvisorie non usate cambiano di continuo: si mostra solo l'ultima.
      if (!h.final && !h.result) { state.hearing = h.text; renderHeard(); return; }
      state.hearing = '';
      let outcome;
      if (h.final && !h.text) outcome = d.dropped(h.guess);
      else if (!h.result) outcome = h.accepting ? d.ignoredUsed : running() ? d.ignoredAnswered : d.ignoredIdle;
      else if (h.result.step === null) outcome = d.notNote;
      else outcome = h.result.step === state.note.step ? d.right(noteName(h.result.step))
        : d.wrong(noteName(h.result.step), noteName(state.note.step));
      state.heard.unshift(`«${h.text}»${!h.final ? d.partial : h.dropped && h.text ? d.fromGuess : ''} → ${outcome}`);
      state.heard.length = Math.min(state.heard.length, 8);
      renderHeard();
    },
    onResult({ step }) {
      if (step === null) { state.notHeard = true; renderVoice(); } else answer(step, true);
    },
    onState(s, error) {
      state.voiceError = error;
      renderVoice();
      // Mentre si carica il modello il tempo non scorre.
      if (s === 'loading') stopCountdown();
      else if (state.loading && state.phase === 'ask' && state.view === 'practice') startCountdown();
      state.loading = s === 'loading';
    },
  });

  function renderVoice() {
    const s = voice.state;
    $('voice').setAttribute('aria-pressed', s !== 'off');
    $('voice-label').textContent = t.voice[s];
    $('voice-status').textContent = s === 'loading' ? t.loading
      : s === 'listening' ? (state.notHeard ? t.notHeard : t.listening)
        : state.voiceError ? t.err[state.voiceError] : '';
    $('voice-status').classList.toggle('error', s === 'off' && !!state.voiceError);
    $('voice-privacy').hidden = s === 'off';
  }

  function renderHeard() {
    $('voice-debug').hidden = !settings.debugVoice;
    $('voice-live').textContent = state.hearing ? t.debug.live(state.hearing) : '';
    $('voice-heard').replaceChildren(...state.heard.map((line) => {
      const li = document.createElement('li');
      li.textContent = line;
      return li;
    }));
  }

  /* ---------- Statistiche ---------- */
  function statusTag(s) {
    return `<span class="tag"><i class="dot ${s}" aria-hidden="true">${s === 'few' ? '1' : ICONS[s]}</i>${t.status[s]}</span>`;
  }

  function row(a) {
    const bits = [pct(a.accuracy), secs(a.time), t.count(a.total)];
    if (a.confusedWith !== null) bits.push(t.confused(noteName(a.confusedWith)));
    return `<li><i class="dot ${a.status}" role="img" aria-label="${t.status[a.status]}">${icon(a)}</i>
      <span><b>${noteName(a.note.step)}</b> ${t[a.note.clef + 'Clef']}, ${t.place(a.note.pos)}<small>${bits.join(' · ')}</small></span></li>`;
  }

  function mapSvg(clef, items) {
    const step = 27, x0 = 58;
    const min = Math.min(-1, ...items.map((a) => a.note.pos)), max = Math.max(9, ...items.map((a) => a.note.pos));
    const width = x0 + (max - min) * step + 22;
    const top = Math.min(-18, staff.y(max) - 9), base = Math.max(60, staff.y(min) + 9);
    const byPos = new Map(items.map((a) => [a.note.pos, a]));
    let out = '';
    for (let pos = min; pos <= max; pos++) {
      const a = byPos.get(pos) || core.analyse(`${clef}:${pos}`, null);
      const x = x0 + (pos - min) * step;
      const tip = `${noteName(a.note.step)}, ${t.place(pos)}: ${t.status[a.status]}${a.recent ? ` (${t.count(a.total)}, ${pct(a.accuracy)}, ${secs(a.time)})` : ''}`;
      out += `<g class="cell" tabindex="0" role="img" aria-label="${tip}" data-tip="${tip}">
        <rect class="hit" x="${x - step / 2}" y="${top}" width="${step}" height="${base - top + 34}"/>
        ${staff.noteAt(x, pos)}
        <text class="name" x="${x}" y="${base + 8}">${noteName(a.note.step)}</text>
        <circle class="dot ${a.status}" cx="${x}" cy="${base + 21}" r="6.5"/>
        <text class="icon ${a.status}" x="${x}" y="${base + 24.2}">${icon(a)}</text></g>`;
    }
    return `<h3>${t[clef + 'Clef']}</h3><div class="scroll"><svg class="map" style="min-width:${Math.round(width * 1.35)}px" viewBox="0 ${top} ${width} ${base - top + 34}">${staff.lines(width)}${staff.clefPath(clef)}${out}</svg></div>`;
  }

  function renderStats() {
    const all = Object.entries(stats).map(([k, e]) => core.analyse(k, e))
      .sort((a, b) => a.note.clef.localeCompare(b.note.clef) * -1 || a.note.pos - b.note.pos);
    const s = core.summary(stats);
    if (!s.n) { $('stats-body').innerHTML = `<p class="empty">${t.empty}</p>`; return; }
    const improve = all.filter((a) => a.status === 'bad' || a.status === 'slow')
      .sort((a, b) => (a.status === b.status ? a.accuracy - b.accuracy || b.time - a.time : a.status === 'bad' ? -1 : 1));
    const fine = all.filter((a) => a.status === 'good');
    const few = all.filter((a) => a.status === 'few').sort((a, b) => b.recent - a.recent);
    const clefs = ['treble', 'bass'].filter((c) => all.some((a) => a.note.clef === c));
    $('stats-body').innerHTML = `
      <dl class="tiles">
        <div><dt>${t.answers}</dt><dd>${s.n.toLocaleString('it')}</dd></div>
        <div><dt>${t.accuracy}</dt><dd>${pct(s.accuracy)}</dd></div>
        <div><dt>${t.time}</dt><dd>${secs(s.time)}</dd></div>
      </dl>
      <section><h2>${t.map}</h2>
        <p class="legend">${['bad', 'slow', 'good', 'few', 'new'].map(statusTag).join('')}</p>
        ${clefs.map((c) => mapSvg(c, all.filter((a) => a.note.clef === c))).join('')}
        <p class="hint">${t.fewHint(core.MIN_ANSWERS)} ${t.basis}</p></section>
      <div class="lists">
        <section><h2>${t.improve}</h2>${improve.length ? `<ul>${improve.map(row).join('')}</ul>` : `<p>${fine.length ? t.noImprove : t.noFine(core.MIN_ANSWERS)}</p>`}</section>
        <section><h2>${t.fine}</h2>${fine.length ? `<ul>${fine.map(row).join('')}</ul>` : `<p>${t.noFine(core.MIN_ANSWERS)}</p>`}</section>
        ${few.length ? `<section><h2>${t.few}</h2><ul>${few.map(row).join('')}</ul></section>` : ''}
      </div>
      <details><summary>${t.table}</summary><div class="scroll"><table>
        <thead><tr>${[t.clef, t.note, t.position, t.answers, t.accuracy, t.time, t.verdict].map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
        <tbody>${all.map((a) => `<tr><td>${t[a.note.clef]}</td><td>${noteName(a.note.step)}</td><td>${t.place(a.note.pos)}</td><td>${a.total}</td><td>${pct(a.accuracy)}</td><td>${secs(a.time)}</td><td>${t.status[a.status]}</td></tr>`).join('')}</tbody>
      </table></div></details>
      <button type="button" id="reset" class="plain">${t.reset}</button>`;
    $('reset').onclick = () => {
      if (!confirm(t.confirmReset)) return;
      stats = {}; resetSession(); state.phase = 'ready'; state.resumeVoice = false;
      if (voice.state !== 'off') voice.stop();
      save('stats', stats);
      renderStats();
    };
  }

  function showTip(target) {
    const tip = $('tip');
    const cell = target && target.closest ? target.closest('[data-tip]') : null;
    tip.hidden = !cell;
    if (!cell) return;
    tip.textContent = cell.dataset.tip;
    const r = cell.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 6)}px`;
  }

  /* ---------- Impostazioni e navigazione ---------- */
  function renderSettings() {
    $('timer').value = settings.timer ? settings.timer.toLocaleString('it') : '';
    for (const input of document.querySelectorAll('#settings input:not(#timer)')) {
      const value = settings[input.name];
      input.checked = input.type === 'checkbox' ? value : input.value === String(value);
    }
    $('ledgers-field').disabled = settings.range === 'staff';
    renderHeard();
  }

  function show(view) {
    if (view === 'stats') pause();
    state.view = view;
    for (const v of ['practice', 'stats']) {
      $(v).hidden = v !== view;
      $(`tab-${v}`).setAttribute('aria-pressed', v === view);
    }
    showTip(null);
    if (view === 'stats') renderStats(); else renderSession();
  }

  function init() {
    for (let step = 0; step < 7; step++) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.step = step;
      b.innerHTML = `<span>${noteName(step)}</span><kbd aria-hidden="true">${step + 1}</kbd>`;
      b.onclick = () => press(step);
      $('pad').append(b);
    }
    $('voice').onclick = () => {
      // La scelta vale anche per dopo una pausa o per la sessione successiva.
      state.resumeVoice = voice.state === 'off';
      if (state.resumeVoice) voice.start(); else voice.stop();
    };
    $('again').onclick = () => { resetSession(); begin(); };
    $('start').onclick = begin;
    $('pause').onclick = pause;
    $('restart').onclick = restart;
    $('restart-paused').onclick = restart;
    $('resume').onclick = begin;
    $('see-stats').onclick = () => show('stats');
    $('tab-practice').onclick = () => { if (state.view !== 'practice') show('practice'); };
    $('tab-stats').onclick = () => { if (state.view !== 'stats') show('stats'); };
    $('settings').onsubmit = (e) => { e.preventDefault(); $('timer').blur(); };
    // Mentre si scrive il timer è fermo; uscendo riparte sulla stessa nota: chi esce
    // toccando un tasto deve rispondere alla nota che vede.
    $('timer').onfocus = () => { if (state.phase === 'ask') stopCountdown(); };
    $('timer').onblur = () => { if (state.phase === 'ask') { state.timed = false; startCountdown(); } };
    $('settings').onchange = ({ target }) => {
      if (target.name === 'timer') {
        const value = core.parseTimer(target.value);
        $('timer-error').textContent = value === null ? t.timerError(core.TIMER_MIN.toLocaleString('it'), core.TIMER_MAX) : '';
        target.setAttribute('aria-invalid', value === null);
        if (value === null) return;
        settings.timer = value;
        save('settings', settings);
        renderSettings();
        return;
      }
      settings[target.name] = target.type === 'checkbox' ? target.checked
        : ['ledgers', 'limit'].includes(target.name) ? Number(target.value) : target.value;
      save('settings', settings);
      if (['clef', 'range', 'ledgers'].includes(target.name) && running()) next();
      if (target.name === 'limit') { if (running() && limitReached()) next(); else renderSession(); }
      renderSettings();
    };
    addEventListener('keydown', (e) => {
      if (state.view !== 'practice' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.id === 'timer') return;
      const step = '1234567'.indexOf(e.key);
      if (step >= 0 && e.key.length === 1) press(step);
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (running()) pause();
      else if (voice.state !== 'off') { state.resumeVoice = true; voice.stop(); } // niente microfono in secondo piano
    });
    const body = $('stats-body');
    body.addEventListener('pointerover', (e) => showTip(e.target));
    body.addEventListener('pointerleave', () => showTip(null));
    body.addEventListener('focusin', (e) => showTip(e.target));
    body.addEventListener('focusout', () => showTip(null));
    addEventListener('scroll', () => showTip(null), { passive: true, capture: true });
    renderSession();
    renderVoice();
    renderSettings();
  }

  NT.app = { state, settings, show, get stats() { return stats; } };
  init();
})(globalThis);
