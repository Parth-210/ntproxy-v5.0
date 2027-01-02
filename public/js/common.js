// Shared by every page: theme, server calls, small building blocks.
// Classroom computers are not always up to date, so the two newer things NTProxy needs are added where they are missing.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { value(i) { return this[i < 0 ? this.length + i : i]; }, writable: true, configurable: true });
if (!crypto.randomUUID) crypto.randomUUID = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join(''); };
const NT = (() => {
  const root = document.documentElement;
  const saved = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  const theme = t => { root.dataset.theme = t; document.querySelectorAll('[data-theme-switch]').forEach(b => { b.innerHTML = icon(t === 'dark' ? 'sun' : 'moon'); b.setAttribute('aria-label', t === 'dark' ? 'Switch to light' : 'Switch to dark'); }); };
  const P = { good: '<circle cx="12" cy="12" r="9"/><path d="M9 9.500v.01M15 9.500v.01M8 14c1.100 1.600 2.500 2.300 4 2.300s2.900-.7 4-2.300"/>', okay: '<circle cx="12" cy="12" r="9"/><path d="M9 9.500v.01M15 9.500v.01M8.500 15h7"/>', bad: '<circle cx="12" cy="12" r="9"/><path d="M9 9.500v.01M15 9.500v.01M8 16.300c1.100-1.600 2.500-2.300 4-2.300s2.900.7 4 2.300"/>', flag: '<path d="M5 21V4.500M5 4.500c4.500-2.500 8 2.500 14 0v9.500c-6 2.500-9.500-2.500-14 0"/>', camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>', link: '<path d="M10 14a4.500 4.500 0 0 0 6.400 0l3-3a4.500 4.500 0 0 0-6.400-6.400L11.500 6M14 10a4.500 4.500 0 0 0-6.400 0l-3 3a4.500 4.500 0 0 0 6.400 6.400L12.500 18"/>', star: '<path d="m12 3.300 2.600 5.600 6.100.700-4.500 4.200 1.200 6L12 16.800l-5.400 3 1.200-6-4.500-4.200 6.100-.700z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>', right: '<path d="M5 12h14M13 6l6 6-6 6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', box: '<path d="M3 4h18v4H3zM4.500 8v11a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V8M10 12h4"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', dots: '<circle cx="5" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="19" cy="12" r="1.200"/>', finger: '<!-- Lucide, ISC licence --><path stroke-width="1.6" d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', left: '<path d="m14 6-6 6 6 6"/>', out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10"/>', screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.500V12l3 2"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/>', shield: '<path d="M12 3 5 6v5c0 4.500 2.900 8 7 10 4.100-2 7-5.500 7-10V6z"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', cap: '<path d="m2 9 10-5 10 5-10 5zM6 11.500V16c2 2.500 10 2.500 12 0v-4.500"/>', scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>', chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.7-4 3.500-6 7.500-6s6.800 2 7.500 6"/>', eye: '<path d="M2.500 12C5 7.500 8.200 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.700 6.500-9.500 6.500S5 16.500 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>' };
  const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  class ApiError extends Error { constructor(status, body) { super(body.error || 'Something went wrong. Please try again.'); this.status = status; this.code = body.code; this.body = body; } }
  let screen = false; // true on a classroom PC, which has its own sign-in
  async function api(path, { method, body, timeout = 15000 } = {}) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), timeout);
    try {
      const r = await fetch('/api' + path, { method: method || (body ? 'POST' : 'GET'), signal: stop.signal, headers: { ...(body || (method && method !== 'GET') ? { 'Content-Type': 'application/json' } : {}), ...(screen ? { 'X-NT-Screen': 'projector' } : {}) }, body: body ? JSON.stringify(body) : method && method !== 'GET' ? '{}' : undefined });
      const data = await r.json().catch(() => null);
      if (!r.ok) { if (data?.code === 'phone' && typeof Help !== 'undefined' && Help.desktop) data.error = 'Turn off Desktop site in your browser menu, then open NTProxy again.'; throw new ApiError(r.status, data || {}); }
      if (data === null) throw new Error('Not an answer from NTProxy, perhaps a Wi-Fi sign-in page.');
      return data;
    } catch (e) {
      if (path === '/report') { if (!(e instanceof ApiError)) e.offline = true; } else failed(e, path, method || (body ? 'POST' : 'GET'), body);
      if (e instanceof ApiError) throw e;
      throw Object.assign(new Error("Can't connect. Check the internet and try again."), { offline: true });
    } finally { clearTimeout(t); }
  }

  /* What goes wrong. A page notes it by itself, each thing once a day per browser, and it waits here until there is internet. */
  const last = [], NOTES = 'nt-notes', day = () => new Date().toDateString(); let gone = false; addEventListener('pagehide', () => { gone = true; }); addEventListener('pageshow', () => { gone = false; });
  const heard = t => { last.push(`${new Date().toLocaleTimeString('en-IN', { hour12: false })} ${t}`); if (last.length > 5) last.shift(); };
  const place = () => ({ page: location.pathname + location.hash.slice(0, 60), size: `${innerWidth}x${innerHeight}`, app: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true });
  const kept = () => { let n; try { n = JSON.parse(saved(NOTES)); } catch {} return { day: day(), told: n?.day === day() ? n.told : [], wait: n?.wait || [] }; }, keepNotes = n => saved(NOTES, JSON.stringify(n));
  function note(text, contact) {
    text = String(text).slice(0, 300); if (window.top !== window) return; const n = kept(); if (n.told.includes(text) || n.told.length > 30) return;
    n.told.push(text); n.wait = [...n.wait, { text, contact, at: Date.now(), ...place() }].slice(-8); keepNotes(n); setTimeout(passOn, 1500);
  }
  let passing = false; async function passOn() {
    if (passing || window.top !== window) return; passing = true;
    try { for (let i = 0; i < 8; i++) { const { at, ...x } = kept().wait[0] || {}; if (!at) break; try { await api('/report', { body: { ...x, ago: Date.now() - at } }); } catch (e) { if (e.offline || e.status >= 500) break; } const n = kept(); n.wait.shift(); keepNotes(n); } } finally { passing = false; }
  }
  function failed(e, path, how, body) {
    const at = `${how} ${path.replace(/\?.*/, '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}|\d+/g, 'x')}`, known = e instanceof ApiError; if (gone) return; if (e.status !== 401) heard(`${at}: ${known ? e.message : 'no connection'}`);
    if (e.status >= 500) note('The server could not answer: ' + at); else if (e.status === 429 || e.code === 'unknown') note(e.message, body?.email); else if (!known && how !== 'GET' && !/logout|stay/.test(path)) note('No connection: ' + at);
  }
  // A mistake in the page itself. Answers from the server are dealt with above.
  const broke = e => { if (!e || e instanceof ApiError || e.offline || e.name === 'AbortError') return; const t = `Page error: ${e.message || e}`, at = /([\w-]+\.js)[^\s)]*?(:\d+)/.exec(e.stack || ''); heard(t); note(t + (at ? ` (${at[1]}${at[2]})` : '')); };
  addEventListener('error', e => { if (e.error) broke(e.error); }); addEventListener('unhandledrejection', e => broke(e.reason));
  setTimeout(() => { if (saved(NOTES)) passOn(); }, 6000);
  const tell = () => el('button.tell', { type: 'button', 'data-report': true, svg: 'flag' }, 'Report a problem'), like = () => el('button.tell', { type: 'button', 'data-feedback': true, title: 'Give feedback', svg: 'good' }, 'Give feedback'), talk = () => el('div.talk', tell(), like());
  let form; const report = async b => { const free = spin(b); try { await (form ||= new Promise((ok, no) => { const s = el('script', { src: '/js/report.js', onload: ok, onerror: () => { s.remove(); no(new Error("Can't connect. Check the internet and try again.")); } }); document.head.append(s); }).catch(x => { form = null; throw x; })); free(); await (b.matches('[data-feedback]') ? Report.feedback() : Report()); } catch (x) { toast(x.message); } finally { free(); } };

  const name = () => { const s = document.createElement('span'), b = document.createElement('span'); s.className = 'name'; b.className = 'nt'; b.textContent = 'NT'; s.append(b, 'Proxy'); return s; };
  // el('p.mut', 'text') or el('button.btn', { onclick }, child, child). Text is always plain text.
  function el(what, ...rest) {
    const [tag, ...cls] = what.split('.'), n = document.createElement(tag || 'div');
    if (cls.length) n.className = cls.join(' ');
    for (const x of rest.flat()) {
      if (x == null || x === false) continue;
      if (x.nodeType) n.append(x);
      else if (typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (v == null || v === false) continue; if (k === 'svg') n.insertAdjacentHTML('beforeend', icon(v)); else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
      // The name always carries its blue NT.
      else if (tag !== 'option' && /NTProxy/.test(x)) String(x).split(/(NTProxy)/).forEach(p => n.append(p === 'NTProxy' ? name() : p));
      else n.append(String(x));
    }
    return n;
  }
  let tt;
  // toast('Saved') or toast('Marked absent', { text: 'Undo', run }).
  function toast(msg, act, ms = act ? 7000 : 3500) {
    document.getElementById('toast')?.remove(); const t = el('div', { id: 'toast', role: 'status' }, el('span', msg), act && el('button', { type: 'button', onclick: () => { t.remove(); act.run(); } }, act.text));
    (document.querySelector('dialog[open]:not(.bye)') || document.body).append(t); clearTimeout(tt); tt = setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 200); }, ms);
  }
  const spin = b => { b.classList.add('busy'); b.disabled = true; return () => { b.classList.remove('busy'); b.disabled = false; }; };
  // A question with its own buttons. Resolves to the value of the one pressed, or null.
  // Enter in a field presses the last button. A click outside or Esc cancels.
  function ask(title, content, buttons, cls) {
    return new Promise(done => {
      const press = async (b, btn) => { if (btn.classList.contains('busy')) return;
        if (b.run) { const free = spin(btn), er = d.querySelector('.err'); if (er) er.textContent = ''; try { const v = await b.run(); if (v === false) return; d.result = v ?? b.value; } catch (x) { if (er) er.textContent = x.message; else toast(x.message); return; } finally { free(); } } else d.result = b.value;
        shut();
      };
      const acts = buttons.map((b, i) => el('button.btn' + (b.kind ? '.' + b.kind : ''), i === buttons.length - 1 ? { type: 'submit' } : { type: 'button', onclick: e => press(b, e.currentTarget) }, b.text));
      const d = el('dialog' + (cls ? '.' + cls : ''), { 'aria-label': title }, el('form', { novalidate: true, onsubmit: e => { e.preventDefault(); const l = acts[acts.length - 1]; if (!l.disabled) press(buttons[buttons.length - 1], l); } }, el('h2', title), typeof content === 'string' ? el('p.mut', { style: 'margin-top:.6rem' }, content) : content, el('div.acts', acts)));
      const shut = () => { d.classList.add('bye'); setTimeout(() => d.close(), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : document.body.classList.contains('app') ? 230 : 130); };
      let down; d.onmousedown = e => { down = e.target === d; }; d.onclick = e => { if (down && e.target === d) shut(); };
      d.oncancel = e => { e.preventDefault(); shut(); };
      d.onclose = () => { d.remove(); done(d.result ?? null); };
      d.shut = shut; document.body.append(d); d.showModal();
    });
  }
  // A small menu under a button. items: { text, svg, kind, run }
  function menu(btn, items) {
    if (document.querySelector('.menu')) return document.querySelector('.menu').off();
    const m = el('div.menu', { role: 'menu' }, items.filter(Boolean).map(i => el('button' + (i.kind ? '.' + i.kind : ''), { type: 'button', role: 'menuitem', onclick: () => { m.off(); i.run(); } }, i.svg && { svg: i.svg }, i.text)));
    const out = e => { if (!m.contains(e.target) && !btn.contains(e.target)) m.off(); };
    const key = e => { const l = [...m.children], at = l.indexOf(document.activeElement); if (e.key === 'Escape') { m.off(); btn.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(at + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } };
    m.off = () => { m.remove(); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', key); removeEventListener('hashchange', m.off); removeEventListener('resize', m.off); };
    document.body.append(m); btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), up = r.bottom + m.offsetHeight + 12 > innerHeight;
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, up ? r.top - m.offsetHeight - 6 : r.bottom + 6) + scrollY + 'px';
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', key); addEventListener('hashchange', m.off); addEventListener('resize', m.off); m.firstChild.focus();
  }
  // Grey shapes, only when an answer takes long enough to notice.
  function loading(box, rows = 7) { const t = setTimeout(() => box.replaceChildren(el('div.skel', { 'aria-label': 'Loading' }, el('i.t'), Array.from({ length: rows }, () => el('i')))), 160); return () => clearTimeout(t); }
  const initials = n => String(n).replace(/^(prof|dr|mr|ms|mrs)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  // A searchable, sortable table. cols: { h, v: row => cell, s: row => sort value, r: right-aligned, c: class }
  // own: true on the first column when its cell brings its own buttons.
  // pick: { set, key, change } adds checkboxes; Shift selects a run. memo: remembers the search and the order for the next table.
  // match: text => row => true, in place of the usual search. keep: the first filter. seen: told what is shown after every change.
  // A long list is drawn a part at a time, the next one when its end comes near.
  function table({ rows, cols, find, open, pick, none = 'Nothing matches your search.', empty, place = 'Search', sort, memo = {}, match, seen, keep = () => true }) {
    let by = memo.by ?? sort?.[0] ?? -1, dir = memo.dir ?? sort?.[1] ?? 1, all = rows, hits = [], last = -1, drawn = 0; const near = typeof IntersectionObserver === 'function' && new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) more(); }, { rootMargin: '1500px' });
    const tb = el('tbody'), note = el('p.mut.note'), q = el('input', { type: 'search', placeholder: place, 'aria-label': place }), box = el('label.search', { svg: 'search' }, q);
    const allBox = pick && el('input', { type: 'checkbox', 'aria-label': 'Select everyone shown', onchange: () => { hits.forEach(r => pick.set[allBox.checked ? 'add' : 'delete'](pick.key(r))); fill(); pick.change(); } });
    const tick = (i, on, shift) => { const [a, b] = shift && last >= 0 ? [Math.min(last, i), Math.max(last, i)] : [i, i]; for (let j = a; j <= b; j++) pick.set[on ? 'add' : 'delete'](pick.key(hits[j])); last = i; mark(); pick.change(); };
    const mark = () => { [...tb.children].forEach((tr, i) => { const on = pick.set.has(pick.key(hits[i])); tr.classList.toggle('on', on); tr.firstChild.firstChild.checked = on; }); const n = hits.filter(r => pick.set.has(pick.key(r))).length; allBox.checked = n > 0 && n === hits.length; allBox.indeterminate = n > 0 && n < hits.length; };
    const heads = cols.map((c, i) => el('th' + (c.r ? '.r' : '') + (c.c ? '.' + c.c : ''), { scope: 'col' }, c.s ? el('button', { type: 'button', onclick: () => { dir = by === i ? -dir : c.r ? -1 : 1; by = i; fill(); } }, c.h) : c.h));
    function fill() {
      memo.q = q.value; if (by >= 0) { memo.by = by; memo.dir = dir; } const k = q.value.trim().toLowerCase().split(/\s+/), ok = match ? match(q.value) : r => { const t = find(r).toLowerCase(); return k.every(w => t.includes(w)); }; let hit = all.filter(r => keep(r) && ok(r));
      if (by >= 0) { const f = cols[by].s; hit = [...hit].sort((a, b) => { const x = f(a), y = f(b); return (x == null) - (y == null) || (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true })) * dir; }); }
      hits = hit; last = -1;
      heads.forEach((h, i) => (cols[i].s ? h.setAttribute('aria-sort', i === by ? (dir > 0 ? 'ascending' : 'descending') : 'none') : 0));
      note.textContent = hit.length ? '' : all.length ? none : ''; tb.replaceChildren(); drawn = 0; more(); seen?.(hits);
    }
    function more() {
      if (drawn >= hits.length) return false; tb.append(...hits.slice(drawn, near ? drawn + 120 : undefined).map(r => el('tr' + (open || pick ? '.go' : ''), pick ? { onclick: e => { const i = hits.indexOf(r), box = e.target.closest('input'); if (e.shiftKey) getSelection().removeAllRanges(); tick(i, box ? box.checked : !pick.set.has(pick.key(r)), e.shiftKey); } } : open ? { onclick: e => e.target.closest('button,a,input') || open(r) } : {}, pick && el('td.tick', el('input', { type: 'checkbox', 'aria-label': 'Select ' + pick.key(r) })), cols.map((c, i) => { const x = c.v(r), k = (c.r ? '.r' : '') + (c.c ? '.' + c.c : ''); return i ? el('td' + k, { 'data-h': !/^(Name|Status|Email)?$/.test(c.h) && c.h }, x ?? '') : el('th' + k, { scope: 'row' }, open && !pick && !c.own ? el('button', { type: 'button', onclick: () => open(r) }, x) : x); }))));
      drawn = tb.children.length; if (pick) mark(); if (near) { near.disconnect(); if (drawn < hits.length) near.observe(tb.lastChild); } return true;
    }
    q.value = memo.q || ''; q.oninput = fill; fill();
    return { search: box, set: r => { all = r; fill(); }, filter: f => { keep = f; fill(); }, shown: () => hits, redraw: fill, more, body: rows.length || !empty ? [el('div.scroll' + (pick ? '' : '.cards'), el('table', el('thead', el('tr', pick && el('th.tick', allBox), heads)), tb)), note] : [empty] };
  }
  const nothing = (svg, head, say, ...more) => el('div.empty', el('span.badge', { svg }), el('h2', head), el('p', say), ...more);
  // 100% only when nobody is missing.
  const pct = (a, b) => (b ? (a >= b ? 100 : Math.min(99, Math.round(100 * a / b))) + '%' : '');
  // Counts up or down to a number, so a change is noticed.
  function count(n, to) {
    if (n.goal === to) return; const from = n.goal ?? to; n.goal = to; cancelAnimationFrame(n.raf);
    if (from === to || matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden) { n.textContent = to; return; }
    const t0 = performance.now(), go = t => { const p = Math.min(1, (t - t0) / 350); n.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3)); if (p < 1) n.raf = requestAnimationFrame(go); }; n.raf = requestAnimationFrame(go);
  }
  // Always the time in Surat, because a classroom computer can be set to the wrong part of the world.
  const usual = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); // made once, because long lists use it thousands of times
  const when = (d, o) => (o ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...o }) : usual.format(new Date(d))), today = (d = Date.now()) => new Date(+new Date(d) + 5.5 * 36e5).toISOString().slice(0, 10);

  // Follows the phone or computer until someone chooses here. The classroom screen starts light, which reads best on a projector.
  const dark = matchMedia('(prefers-color-scheme: dark)'), own = () => (dark.matches && !root.classList.contains('screen') ? 'dark' : 'light');
  theme(saved('nt-theme') || own()); dark.addEventListener?.('change', () => { if (!saved('nt-theme')) theme(own()); });
  document.addEventListener('DOMContentLoaded', () => { theme(root.dataset.theme); document.querySelectorAll('[data-report]:empty').forEach(b => b.replaceWith(tell())); document.querySelectorAll('[data-feedback]:empty').forEach(b => b.replaceWith(like())); });
  document.addEventListener('click', e => { if (e.target.closest('[data-theme-switch]')) flip(); const b = e.target.closest('[data-report],[data-feedback]'); if (b) report(b); });
  const flip = () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; saved('nt-theme', t); theme(t); };
  return { tell, talk, note, place, last: () => last, api, el, icon, toast, ask, menu, flip, spin, loading, initials, table, nothing, count, pct, when, day: today, saved, useScreen: v => { screen = v; }, $: s => document.querySelector(s) };
})();
