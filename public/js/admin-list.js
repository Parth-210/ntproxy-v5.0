// Lists with filters. What is chosen is kept in the address, such as #students?passkey=no&batch=2025,
// so going back, a refresh or a link all show the same list.
const List = (() => {
  const { el, toast } = NT, last = {}; let now = null;
  const at = () => { const [, page = '', id = '', ask = ''] = /^#?([^=?]*)(?:=([^?]*))?(?:\?(.*))?$/.exec(location.hash) || []; return { page, id, ask: new URLSearchParams(ask) }; };
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), ROLLS = /[A-Z]{1,6}\d{2}[A-Z]{1,6}\d{1,4}/g;
  // Every cell says which column it is in, because a phone lays them out differently.
  const kind = (h, c) => [c, 'c-' + (slug(h) || 'do')].filter(Boolean).join('.');
  // Spreadsheets run cells that start with these characters as formulas.
  const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function download(name, table) {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + table.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' })), a = el('a', { href: url, download: name + '.csv' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10e3);
  }
  async function copy(text, say) {
    try { await navigator.clipboard.writeText(text); } catch { const t = el('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) return toast("This browser didn't allow copying."); }
    toast(say);
  }
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : /(s|ss|ch)$/.test(one) ? 'es' : 's'}`;

  // filters: { key, any: 'All batches', of: row => value or values, options: [[value, label]] or value => label, day: true for a date }
  // sheet: [[heading, row => value]], what Download writes. rolls: true lets many roll numbers be pasted into the search.
  function make({ page, one, rows, cols, find, filters = [], place, open, empty, sheet, rolls, sort, changed, bar }) {
    const { ask } = at(), chosen = Object.fromEntries(filters.map(f => [f.key, ask.get(f.key) || ''])), values = (f, r) => [].concat(f.of(r)).map(String), by = ask.get('sort') || '';
    const text = new Map(rows.map(r => [r, find(r).toLowerCase()])), heads = cols.map(c => slug(c[0])), i = heads.indexOf(by.replace(/^-/, '')), memo = { q: ask.get('q') || '', ...(i >= 0 && cols[i][3] ? { by: i, dir: by[0] === '-' ? -1 : 1 } : {}) };
    const count = el('span', { 'aria-live': 'polite' }), odd = el('p.mut.note'), clear = ['pc', 'ph'].map(c => el('button.link.wipe.' + c, { type: 'button', onclick: () => { filters.forEach(f => { chosen[f.key] = ''; }); t.search.querySelector('input').value = ''; t.redraw(); } }, 'Clear filters')); // one beside the search, one in the row that slides on a phone
    let want = null, hit = () => true, wait, t;
    const match = q => { const l = rolls ? [...new Set(q.toUpperCase().match(ROLLS) || [])] : []; want = l.length > 1 ? l : null; if (want) { const s = new Set(want); return hit = r => s.has(r.roll); } const k = q.toLowerCase().split(/\s+/).filter(Boolean); return hit = r => { const x = text.get(r); return k.every(w => x.includes(w)); }; };
    const picks = filters.map(f => {
      const s = el('select.sift', { 'aria-label': f.any, onchange: () => { chosen[f.key] = s.value === 'day' ? NT.day() : s.value; t.redraw(); } }), d = f.day && el('input.sift', { type: 'date', max: NT.day(), 'aria-label': 'Day', onchange: () => { if (d.value) { chosen[f.key] = d.value; t.redraw(); } } });
      return { f, s, d };
    });
    const inside = (r, but) => filters.every(f => f === but || !chosen[f.key] || values(f, r).includes(chosen[f.key]));
    // Every choice says how many it would leave, with the other filters as they are.
    function draw({ f, s, d }) {
      const n = new Map(), v = chosen[f.key], day = f.day && /^\d{4}-/.test(v); for (const r of rows) if (hit(r) && inside(r, f)) for (const x of values(f, r)) n.set(x, (n.get(x) || 0) + 1);
      const known = Array.isArray(f.options) ? f.options : [...new Set(rows.flatMap(r => values(f, r)))].filter(x => x && (n.has(x) || x === v)).map(x => [x, f.options(x)]).sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true }) * (f.down ? -1 : 1));
      if (v && !day && !known.some(([x]) => x === v)) known.push([v, v]);
      s.replaceChildren(el('option', { value: '' }, f.any), ...known.map(([x, label]) => el('option', { value: x }, `${label} (${n.get(x) || 0})`)), ...(f.day ? [el('option', { value: 'day' }, 'Choose a day')] : [])); s.value = day ? 'day' : v; s.classList.toggle('on', !!v);
      if (d) { d.hidden = !day; d.classList.toggle('on', day); if (day) d.value = v; }
    }
    function put() {
      clearTimeout(wait); const w = at(); if (w.page !== page || w.id) return; const p = new URLSearchParams(); for (const f of filters) if (chosen[f.key]) p.set(f.key, chosen[f.key]); if (memo.q?.trim()) p.set('q', memo.q.trim()); if (memo.by >= 0) p.set('sort', (memo.dir < 0 ? '-' : '') + heads[memo.by]);
      const h = '#' + page + (p.size || [...p].length ? '?' + p : ''); last[page] = h; if (h !== location.hash) try { history.replaceState(history.state, '', h); } catch {}
    }
    const seen = l => {
      count.textContent = l.length === rows.length ? many(rows.length, one) : `${l.length} of ${many(rows.length, one)}`; clear.forEach(b => { b.hidden = !memo.q?.trim() && !filters.some(f => chosen[f.key]); }); picks.forEach(draw);
      const none = want && want.filter(x => !rows.some(r => r.roll === x)); odd.textContent = none?.length ? `Not on the list: ${none.slice(0, 20).join(', ')}${none.length > 20 ? ` and ${none.length - 20} more` : ''}` : ''; changed?.(l, want); clearTimeout(wait); wait = setTimeout(put, 200);
    };
    t = NT.table({ rows, cols: cols.map(([h, v, r, s, c]) => ({ h, v, r, s, c: kind(h, c) })), find, match, memo, seen, sort, keep: r => inside(r), place, empty, open: open && (r => { put(); open(r); }), none: 'Nothing matches. Clear the filters to see everything.' }); now = t;
    const name = () => [page, ...picks.filter(({ f }) => chosen[f.key]).map(({ f, s }) => slug(/^\d{4}-/.test(chosen[f.key]) ? chosen[f.key] : s.selectedOptions[0].textContent.replace(/ \(\d+\)$/, '')))].join('-');
    return { count, shown: t.shown, save: sheet && el('button.btn.soft', { onclick: () => { const l = t.shown(); if (!l.length) return toast('There is nothing to download.'); download(name(), [sheet.map(c => c[0]), ...l.map(r => sheet.map(c => c[1](r)))]); } }, 'Download'), body: rows.length ? [el('div.filters', t.search, clear[0]), el('div.sifts', picks.flatMap(({ s, d }) => [s, d]), clear[1]), odd, bar || '', ...t.body] : t.body };
  }
  // Draws enough of a long list to scroll back to where someone was.
  const upTo = y => { while (now?.more && document.documentElement.scrollHeight < y + innerHeight && now.more()); };
  return { at, last, make, kind, copy, many, upTo, download, reset: () => { now = null; } };
})();
