/* Disegno del pentagramma in SVG. Uno spazio del rigo = 10 unità; y(8) = 0, y(0) = 40. */
(function (root) {
  const NT = (root.NT = root.NT || {});
  const y = (pos) => 40 - pos * 5;

  function clefPath(clef) {
    return clef === 'treble'
      ? `<path class="ink" transform="translate(6 ${y(2)})" d="${NT.glyphs.G}"/>`
      : `<path class="ink" transform="translate(6 ${y(6)})" d="${NT.glyphs.F}"/>`;
  }
  function lines(width) {
    return [0, 2, 4, 6, 8].map((p) => `<path class="line" d="M0 ${y(p)}H${width}"/>`).join('');
  }
  function noteAt(x, pos, cls = '') {
    let out = '';
    const n = NT.core.ledgerCount(pos);
    for (let i = 1; i <= n; i++) {
      out += `<path class="line ledger" d="M${x - 13.5} ${y(pos < 0 ? -2 * i : 8 + 2 * i)}h27"/>`;
    }
    return `${out}<path class="head ${cls}" transform="translate(${x - 8.45} ${y(pos)})" d="${NT.glyphs.whole}"/>`;
  }

  function question(note, positions, cls) {
    const top = Math.min(-18, y(Math.max(...positions)) - 9);
    const bottom = Math.max(60, y(Math.min(...positions)) + 9);
    return `<svg viewBox="0 ${top} 130 ${bottom - top}" aria-hidden="true">${lines(130)}${clefPath(note.clef)}${noteAt(82, note.pos, cls)}</svg>`;
  }

  NT.staff = { y, clefPath, lines, noteAt, question };
})(globalThis);
