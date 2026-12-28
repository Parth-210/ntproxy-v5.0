// What to do when the phone or browser itself is in the way. Shown only then.
const Help = (() => {
  const { el } = NT, ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua), android = /android/i.test(ua), inside = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // An app's own little browser (Instagram and so on) can't keep a passkey.
  const app = /; wv\)|FBAN|FBAV|Instagram|Snapchat|MicroMessenger/i.test(ua) || (ios && !inside && !/safari\//i.test(ua));
  const chrome = android && !app && /chrome\//i.test(ua) && !/SamsungBrowser|OPR\/|EdgA|Miui|UCBrowser|HeyTap|VivoBrowser|HuaweiBrowser|YaBrowser|DuckDuckGo|Version\//i.test(ua);
  // A phone or tablet that says it is a computer: "Desktop site" is on.
  const desktop = !ios && !android && !/windows|cros/i.test(ua) && navigator.maxTouchPoints > 1 && matchMedia('(pointer:coarse)').matches;
  const text = t => t.split('*').map((x, i) => (i % 2 ? el('b', x) : x)), steps = list => el('ol.steps', list.map(t => el('li', el('span', text(t)))));
  const site = location.host, hand = 'Your professor can mark you by hand until then.';
  const camera = system => steps(system ? ios ? ['Open your iPhone *Settings*.', 'Tap *Apps*, then *Safari*, then *Camera*.', 'Choose *Allow* and come back here.'] : ['Open your phone *Settings*, then *Apps*.', `Tap *${chrome ? 'Chrome' : 'your browser'}*, then *Permissions*, then *Camera*.`, 'Choose *Allow* and come back here.']
    : ios ? ['Tap the button below, then tap *Allow*.', 'Not asked again? Open *Settings*, *Apps*, *Safari*, *Camera* and choose *Allow*.']
    : inside ? ['Open *Chrome* and tap the *three dots* at the top.', 'Tap *Settings*, *Site settings*, then *Camera*.', `Under Blocked, tap *${site}* and choose *Allow*.`]
    : chrome ? ['Tap the icon just left of the *web address* at the top.', 'Tap *Permissions*, then *Camera*.', 'Turn it *on* and come back here.']
    : ["Open your browser's *Settings*.", 'Find *Site settings* or *Permissions*, then *Camera*.', `Allow it for *${site}* and come back here.`]);
  const passkey = () => steps(ios ? ['Face ID or Touch ID not working? Use your *passcode* instead.', 'Check that your iPhone has a *passcode*.', 'Open *Settings*, tap your name, then *iCloud*, and turn on *Passwords*.', 'Come back and try again.'] : [!chrome && 'Open NTProxy in *Chrome*.', 'Fingerprint not working? Use your *PIN or screen lock* instead.', 'Check that your phone has a *screen lock* and is signed in to *Google*.', 'Update *Chrome* and *Google Play services* in the Play Store.', 'In phone Settings, search for *passkeys* and turn on *Google Password Manager*.'].filter(Boolean));
  // This browser can't keep a passkey, so the way on is a different one.
  function browser() {
    NT.note("This browser can't be used"); const url = location.origin + '/', copy = el('button.btn.soft.wide', { type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = url; }) }, 'Copy link');
    if (chrome) return [el('span.badge.no', { svg: 'finger' }), el('h1', 'Update Chrome'), el('p.sub', `This Chrome is too old for passkeys. They need Android 9 or newer. ${hand}`), el('a.btn.wide', { href: 'https://play.google.com/store/apps/details?id=com.android.chrome' }, 'Update Chrome')];
    return [el('span.badge.no', { svg: 'finger' }), el('h1', ios ? 'Open this in Safari' : 'Open this in Chrome'), el('p.sub', "This browser can't keep your passkey, so you can't sign in here."), ...(ios ? [el('p.sub', 'Copy the link, open Safari and paste it there.')] : [el('a.btn.wide', { href: `intent://${site}/#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end` }, 'Open in Chrome'), el('p.sub', "Didn't open? Copy the link and paste it in Chrome.")]), copy];
  }
  const cookies = () => [el('span.badge.no', { svg: 'x' }), el('h1', 'Turn on cookies'), el('p.sub', "Your browser is blocking cookies, so NTProxy can't keep you signed in."), steps(ios ? ['Open *Settings*, *Apps*, *Safari*, *Advanced*.', 'Turn off *Block All Cookies*.', 'Come back and reload.'] : ["Open your browser's *Settings*, then *Site settings*.", 'Tap *Cookies* or *Third-party cookies* and allow them.', 'Come back and reload.']), el('button.btn.wide', { onclick: () => location.reload() }, 'Reload')];
  const scan = () => steps(['Wipe the *camera lens* and hold the phone still.', 'Move closer, or tap *+* until the QR fills half the screen.', "Still nothing? Open your phone's own *camera app* and point it at the QR.", 'Or ask your professor to *mark you by hand*.']);
  return { ios, android, inside, app, chrome, desktop, hand, steps, camera, passkey, browser, cookies, scan };
})();
