(() => {
  const { api, el, $, saved } = NT, main = $('#main'), HOME = { student: '/student', professor: '/professor', admin: '/admin' };
  const phone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const logo = z => el('img.logo', { src: '/img/logo.svg', alt: '', width: z, height: z });
  const trust = () => el('p.trust', 'Trusted by', el('img', { src: '/img/iiit-surat.webp', alt: '', width: 18, height: 23 }), el('b', 'IIIT Surat'));
  const err = text => el('p.err', { role: 'alert', style: 'margin-top:.9rem' }, text);
  const round = n => el('span.done', { style: 'width:7rem;height:7rem;border-radius:99rem;background:var(--btn);color:var(--ac);display:inline-flex;align-items:center;justify-content:center' }, { svg: n });
  const link = (text, onclick) => el('button.link', { type: 'button', onclick }, text);
  const put = (...x) => { main.classList.remove('tight'); main.replaceChildren(...x.flat().filter(Boolean)); main.querySelector('.done svg')?.setAttribute('width', '56'); main.querySelector('input')?.focus(); };
  const run = async (b, e, fn) => { b.disabled = true; e.textContent = ''; try { await fn(); } catch (x) { e.textContent = x.message; return x; } finally { b.disabled = false; } };
  // The code screen comes back if the phone closes this page while someone reads their email, even in a new tab.
  const KEEP = 'nt-code', keep = v => { try { const s = phone ? localStorage : sessionStorage; return v === undefined ? JSON.parse(s.getItem(KEEP)) : v ? s.setItem(KEEP, JSON.stringify(v)) : s.removeItem(KEEP); } catch { return null; } };
  const sent = () => { const c = keep(); return c && Date.now() - c.at < 600e3 ? c : null; };
  async function send(email, lost, again, name) { const r = await api('/code', { body: { email, lost, again, name, ...(Passkey.works() ? {} : { passkey: false }) }, timeout: 30000 }); if (!r.request) return r; const c = { ...r, lost, name, at: Date.now() }; keep(c); return c; }

  // One of these words instead of an email opens an example with made-up people. Nothing in it reaches the server.
  const EXAMPLES = { student: 'student', prof: 'professor', professor: 'professor', projector: 'projector', admin: 'admin' };
  function email(value = '', note = '') {
    const e = err(note), input = el('input', { type: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: 'false', placeholder: phone ? 'Roll number or email' : 'name@iiitsurat.ac.in', 'aria-label': phone ? 'Roll number or email' : 'College email', required: true }), go = el('button.go', { 'aria-label': 'Continue', svg: 'right' });
    input.value = value;
    put(logo(96), asking ? [el('h1', 'Send a request'), el('p.sub', 'First we check that it is you, with a code to your college email.')] : held ? [el('h1', 'Set up this phone'), el('p.sub', `Your scan for ${held} is saved. Finish this once and you will be marked present.`)] : [el('h1', 'NTProxy'), trust()], el('form', { novalidate: true, onsubmit: ev => { ev.preventDefault(); run(go, e, async () => {
      let v = input.value.replace(/\s/g, '').toLowerCase(); if (EXAMPLES.hasOwnProperty(v)) { try { sessionStorage.removeItem('nt-demo'); } catch {} return location.assign('/demo/' + EXAMPLES[v]); }
      if (v && !v.includes('@')) v += '@iiitsurat.ac.in';
      if (!v && phone) throw new Error('Type your roll number.');
      const c = sent(); if (c?.email === v && Date.now() - c.at < CodeStep.WAIT) return code(c); // came back within the wait: that code still works
      try { const r = await send(v, asking); r.next === 'passkey' ? returning(v, r.asked) : code(r); } catch (x) { if (x.code === 'phone') return location.assign('/student'); if (x.code === 'browser') return wrong(); if (x.code === 'new' && !asking) return put(logo(64), CodeStep.hello(v, { send: async name => code(await send(v, false, null, name)), back: () => email(v) })); if (x.code === 'new') x.code = 'unknown'; if (x.code === 'unknown' && phone) x.message = "That isn't on the college list. Type just your roll number, like ui24cs01. Still stuck? Tap Report a problem below."; throw x; }
    }); } }, el('div.pill.panel', input, go)), !phone && el('p', { style: 'margin-top:1.1rem;font-weight:500' }, 'For professors'), e, !phone && el('a.btn.soft', { href: '/projector', style: 'margin-top:2.5rem' }, 'Projector login'));
  }
  function code(c) {
    put(logo(64), CodeStep(c, { send: c => send(c.email, c.lost, c.request, c.name), back: () => email(c.email), async done(r) {
      keep(null); if (r.role === 'student') known = {};
      if (r.role !== 'student') location.replace(HOME[r.role]); else if (asking) { asking = false; try { await ask(); } catch (x) { if (r.next === 'register') setup(); else returning(c.email); NT.toast(x.message); } } else if (r.next === 'register') setup(); else if (c.lost) await request(); else returning(c.email);
    } }));
  }

  /* Passkeys */
  // The class whose QR was scanned before signing in here. It is counted on the way in, and the scan page shows the result.
  let held = null;
  // Signed in with the emailed code only. They can look at their attendance, but not scan. look: they have been let in to do so.
  let known = null; const onward = async e => { const free = NT.spin(e.currentTarget); try { await api('/passkey/later', { method: 'POST' }); location.replace('/student#attendance'); } catch (x) { NT.toast(x.message); free(); } }, later = () => known && link('Not now, show my attendance', onward);
  /* In class, and the passkey is in the way. A request needs to know who is asking: after the emailed code that is already known,
     before it the code is asked for first. It never sets up or resets anything. */
  let asking = false, got = null; const need = () => (got ||= new Promise((ok, no) => document.head.append(el('script', { src: '/js/request.js', onload: ok, onerror: () => { got = null; no(new Error('This did not load. Check the internet and try again.')); } }))));
  async function ask() { await need(); const r = await Request.ask('passkey'); try { sessionStorage.setItem('nt-scan', JSON.stringify({ result: 'asked', ...r })); } catch {} location.replace('/s'); }
  const calm = known => { const box = el('div'); (async () => { await need(); const c = held ? { name: held } : known ? await Request.running() : {}; if (c) box.replaceChildren(Request.card(known ? ask : async () => { asking = true; email(); }, !known && !held ? 'In class right now? Your professor can still mark you present.' : '')); })().catch(() => {}); return box; };
  const home = r => { if (r?.scan || held) try { sessionStorage.setItem('nt-scan', JSON.stringify(r?.scan || { result: 'late' })); return location.replace('/s'); } catch {} location.replace('/student'); };
  const mine = () => { saved('nt-me', null); saved('nt-pk', '1'); }; // this phone has a passkey, so next time no email is asked for
  async function usePasskey(to) {
    let r; try { r = await Passkey.use(); } catch (x) {
      Passkey.prepareUse(); if (x.cancelled) x.message = to ? 'No passkey found on this phone? Use the phone you set up, or tap Lost or changed phone.' : "That didn't finish. Try again. No passkey on this phone? Set it up below.";
      if (x.code !== 'no-passkey') throw x; saved('nt-pk', null); return email('', x.message); }
    mine(); home(r);
  }
  // A page of its own for a passkey that will not work: it gathers what the phone can tell, and the student adds the rest.
  let page; const load = (tag, at) => new Promise((ok, no) => { const s = el(tag, { ...at, onload: ok, onerror: () => { s.remove(); no(new Error("Can't connect. Check the internet and try again.")); } }); document.head.append(s); });
  const openStuck = async back => { await (page ||= (async () => { await Promise.all([load('link', { rel: 'stylesheet', href: '/css/stuck.css' }), typeof Report === 'undefined' && load('script', { src: '/js/report.js' })]); await load('script', { src: '/js/stuck.js' }); })().catch(x => { page = null; throw x; })); await Stuck(main, back, onward); };
  const stuckPage = back => el('button.btn.soft.wide.getfix', { type: 'button', onclick: async e => { const free = NT.spin(e.currentTarget); try { await openStuck(back); } catch (x) { NT.toast(x.message); } finally { free(); } } }, 'Passkey not working? Get help');
  const wrong = () => put(Help.browser(), stuckPage(start)); // this browser can't keep one
  // With the first failure the usual causes are listed too, and a second one is noted.
  const helped = (e, more) => { let n = 0; const box = more && el('div', { hidden: true }, more()); if (box) e.after(box); return x => { if (!x || x.offline || x.quick) return; if (box) { main.querySelector('.early')?.remove(); box.hidden = false; main.classList.add('tight'); } if (++n > 1) NT.note('Passkey failed twice: ' + x.message); }; };
  // It failed before on this phone, so the way around it shows at once.
  const early = back => (known?.look || known && Passkey.tries().length ? el('div.early', calm(true), stuckPage(back), later()) : null);
  function setup() {
    if (!Passkey.works()) return wrong();
    const e = err(), b = el('button.btn.wide', 'Set up passkey'), lock = el('p.err', { role: 'status', hidden: true, style: 'margin-top:.9rem' }, Passkey.works() ? 'No screen lock or biometrics found. Set one up in phone settings.' : '');
    b.onclick = async () => stuck(await run(b, e, async () => {
      if (!held && Install.due()) Install.ready(); // fetched while the phone asks for the fingerprint
      let r; try { r = await Passkey.create(); }
      catch (x) { if (x.code === 'has-passkey') return returning(); if ([401, 403].includes(x.status)) return email('', 'Type your roll number once more to finish.'); Passkey.prepareCreate(); throw x; } // saved after all, or signed out meanwhile
      mine(); if (r.scan) home(r); else await install();
    }));
    put(round('finger'), el('h1', 'Set up passkey'), el('p.sub', held ? `Use your fingerprint, face or screen lock. You will then be marked present for ${held}.` : 'Sign in with your fingerprint, face or screen lock from now on. No more codes.'), b, lock, e, early(setup)); const stuck = helped(e, () => [calm(true), Help.passkey(), stuckPage(setup), later()]);
    // Checked before the tap, and again when they come back from the settings.
    const look = async () => { if (!b.isConnected) return document.removeEventListener('visibilitychange', look); if (!document.hidden) lock.hidden = await Passkey.ready(); };
    document.addEventListener('visibilitychange', look); look(); Passkey.prepareCreate();
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
  }
  // This phone or this account already has a passkey, so there is no email step.
  function returning(to, asked) {
    if (!Passkey.works()) return wrong();
    const e = err(), b = el('button.btn.wide', { svg: 'finger' }, 'Use passkey'), other = link('Use email instead', () => email());
    b.onclick = async () => { const x = await run(b, e, () => usePasskey(to)); stuck(x); if (x?.cancelled) { other.className = 'btn soft wide'; other.textContent = 'Set up this phone'; } }; Passkey.prepareUse();
    put(logo(96), el('h1', to ? 'Use passkey' : held ? 'One more step' : 'NTProxy'), !to && !held && trust(), el('p.sub', asked ? 'Your reset request is waiting for approval. Your professor can also do it for you in class.' : to ? 'This account already has a passkey. Use the phone you set it up on.' : held ? `Your scan for ${held} is saved. Confirm that it's you.` : 'Sign in with your fingerprint, face or screen lock.'), b, e,
      to ? el('div.pair', link('Change email', () => email(to)), link('Lost or changed phone?', () => lost(to))) : other, early(() => returning(to, asked)));
    const stuck = helped(to ? e : other, () => [calm(!!known), stuckPage(() => returning(to, asked)), later()]); // the way to fix it comes first
  }
  async function lost(to) {
    // The code is behind them already.
    if (known) { if (!await NT.ask('Ask for a reset?', 'Once it is approved, you can set up this phone. Your professor can also do it for you in class.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Ask for a reset', value: true }])) return; try { return await request(); } catch (x) { if (x.status !== 401) return NT.toast(x.message); known = null; } }
    const c = await NT.ask('Ask for a reset?', 'We first send a code to your college email, to check that it is you. Your professor can also do it for you in class.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Send code', run: () => send(to, true) }]);
    if (c) code(c);
  }
  async function request() {
    await api('/passkey/reset', { method: 'POST' });
    put(round('check'), el('h1', 'Request sent'), el('p.sub', 'Once it is approved, sign in with your email again to set up this phone. Until then your professor can mark you by hand.'), calm(true), el('button.btn.wide', { onclick: onward }, 'My attendance'));
  }
  // Asked right after the passkey. An iPhone keeps the app's sign-in apart from the browser's, so there it asks for the passkey once more.
  function install() {
    if (!Install.due()) return home();
    const later = () => { Install.later(); home(); }, b = el('button.btn.wide', Install.ios ? 'Got it' : 'Install');
    b.onclick = Install.ios ? later : async () => { if (await Install.now()) put(round('check'), el('h1', 'NTProxy is installed'), el('p.sub', 'Next time, open it from your Home Screen.'), el('button.btn.wide', { onclick: home }, 'Continue')); };
    return Install.big(home, true, () => put(logo(88), el('h1', Install.title), el('p.sub', Install.why), Install.ios && Install.steps(), b, !Install.ios && link('Not now', later)));
  }

  // A computer that has opened the projector login once goes there from now on. /#login still opens this one, and logging in here ends it.
  const start = () => { if (!navigator.cookieEnabled) return put(Help.cookies()); if (!phone && saved('nt-projector') && location.hash !== '#login') return location.replace('/projector'); const c = sent(); if (c) code(c); else if (phone && Passkey.works() && (saved('nt-pk') || navigator.standalone)) returning(); else email(); };
  api('/me').then(({ user, scan }) => { held = scan || null; if (user?.kind === 'full') return location.replace(HOME[user.role]); known = user?.kind === 'setup' ? user : null; const at = location.hash, came = at === '#passkey' || at === '#setup'; const on = () => !user ? start() : user.next === 'register' ? setup() : returning(user.email, user.asked);
    // #passkey: marked present by request, and now what is wrong with the passkey. #setup: from their attendance, to set it up.
    if (came) { held = null; history.replaceState(null, '', '/'); } else if (known?.look && !held) return location.replace('/student');
    if (at !== '#passkey') return on(); openStuck(on).catch(x => { on(); NT.toast(x.message); }); }, start);
})();
