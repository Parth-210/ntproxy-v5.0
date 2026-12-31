// The pretend server behind the walkthrough's practice screen. /practice is the real projector page with this
// file in front of it: every request is answered here, so nothing reaches NTProxy and nothing is kept.
(() => {
  const D = EXAMPLE, $ = s => document.querySelector(s), tell = what => parent.postMessage({ practice: what }, location.origin), id = '00000000-0000-4000-8000-000000000001';
  // It must not leave a trace on this computer either: only the light or dark choice is read.
  const theme = (() => { try { return localStorage.getItem('nt-theme'); } catch { return null; } })();
  for (const store of ['localStorage', 'sessionStorage']) Object.defineProperty(window, store, { value: { getItem: k => (k === 'nt-theme' ? theme : null), setItem() {}, removeItem() {} } });

  const came = D.students.filter((_, i) => !D.absent.includes(i)).map((s, i) => [(i * 8) % 21, s.roll]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const asker = D.students[D.absent[0]].roll; const marks = new Map(); let live = false, began = 0, inn = false, told = false;
  const all = () => [...marks].map(([r, m]) => [r, m.p, m.by]), say = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  // The pretend students scan one after another, and three never do.
  const scans = () => {
    if (!live) return; const n = Math.max(0, Math.floor((Date.now() - began - 1500) / 330)); came.slice(0, n).forEach(r => { if (!marks.has(r)) marks.set(r, { p: true, by: 's' }); });
    if (n >= came.length + 2 && !told) { told = true; tell('scanned'); }
  };
  window.fetch = async (u, o = {}) => {
    const p = String(u).replace(/^.*?\/api/, '').split('?')[0], b = o.body ? JSON.parse(o.body) : {}; scans();
    if (p === '/me') return say({ user: inn ? { name: 'Practice' } : null });
    if (p === '/projector') { if (String(b.password).trim().toLowerCase() !== D.password) return say({ error: "That password isn't right. The example password is on the left." }, 400); inn = true; tell('in'); return say({ name: 'Practice' }); }
    if (p === '/classrooms') return say([{ id: 1, name: D.name, students: D.students.length, live: null, last: null }]);
    if (p.endsWith('/start')) { live = true; began = Date.now(); told = false; marks.clear(); tell('live'); return say({ session: id }); }
    if (p.endsWith('/live')) { const now = Date.now(), first = Math.floor(now / 1500), from = Math.max(first, +(/from=(\d+)/.exec(u) || [])[1] || 0), codes = []; for (let n = from; n <= first + 20; n++) codes.push({ n, in: n * 1500 - now, ...D.qr[n % D.qr.length] }); return say({ now, ended: false, marks: all(), size: D.students.length, asks: told && !marks.has(asker) ? [{ id: 1, roll: asker, name: D.students[D.absent[0]].name, why: 'camera', unlisted: false }] : [], closes_in: Math.max(0, began + 6e5 - now), codes }); }
    if (p.endsWith('/marks')) { for (const m of b.marks) { if (m.undoes) marks.delete(m.roll); else marks.set(m.roll, { p: m.present, by: 'p' }); } for (const m of b.marks) if (!m.undoes) tell(m.roll === asker ? 'answered' : 'marked'); return say({ marks: all(), missing: [] }); }
    if (p.endsWith('/end')) { live = false; const l = all(); inn = false; tell('ended'); return say({ total: D.students.length, present: l.filter(m => m[1]).length }); }
    if (p.endsWith('/switch')) { live = false; marks.clear(); tell('again'); return say({ out: 0 }); }
    if (p.endsWith('/everyone')) return say({ error: 'Not in the practice. Mark one student by hand instead.' }, 400);
    if (p === '/logout') { inn = false; return say({ ok: true }); }
    if (p === '/sessions/' + id) return say({ id, name: null, nth: 1, class: D.name, students: D.students, marks: all(), started_at: new Date(began).toISOString(), ended_at: null });
    return say({ ok: true });
  };

  // Whatever is typed always lands in the box it is for, wherever the last click was.
  const box = () => (!$('#p-code').hidden ? $('#code') : $('#p-live').hidden ? null : $('#ask').hidden ? $('#type') : $('#ask input'));
  const key = k => {
    const f = box(), put = v => { f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); }; f?.focus();
    if (f && k.length === 1) put(f.value + k);
    else if (f && k === 'Backspace' && f.value) put(f.value.slice(0, -1));
    else if (f?.form && k === 'Enter') f.form.requestSubmit(); else if (f?.id === 'code') {} else (f || document.activeElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  };
  addEventListener('focus', () => { if (document.activeElement === document.body) box()?.focus(); });

  // What only a real classroom PC needs is left out, and what to press next glows softly.
  const css = document.createElement('style'), glow = document.createElement('style'); css.textContent = '#p-code .corner,.bar .icon,#by-mail,#new-room,#leave,#tools{display:none!important}.screen #p-code{padding-top:4rem}'; document.head.append(css, glow);
  addEventListener('message', e => {
    if (e.source !== parent || e.origin !== location.origin) return;
    if (typeof e.data?.key === 'string') key(e.data.key);
    if (typeof e.data?.point === 'string') glow.textContent = e.data.point ? `${e.data.point}{animation:guide 2.2s ease-in-out infinite!important}@keyframes guide{0%,100%{box-shadow:0 0 0 .15rem #2a9fe0}50%{box-shadow:0 0 0 .55rem rgba(42,159,224,.4)}}` : '';
  });
})();
