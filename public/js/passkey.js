// Fingerprint, face or screen lock sign-in.
const Passkey = (() => {
  const from = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const to = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const pack = (c, keys) => ({ id: c.id, rawId: to(c.rawId), type: c.type, authenticatorAttachment: c.authenticatorAttachment || undefined, clientExtensionResults: c.getClientExtensionResults(),
    response: { ...Object.fromEntries(keys.filter(k => c.response[k]).map(k => [k, to(c.response[k])])), ...(c.response.getTransports ? { transports: c.response.getTransports() } : {}) } });
  // Closed, too slow and no passkey on this phone all look the same from here, so each page adds what to do next. An iPhone also
  // refuses at once, without asking, when the tap came before the page was ready. The next tap works.
  let hurried = false;
  const plain = at => e => { const quick = Help.ios && !hurried && Date.now() - at < 400; if (quick) hurried = true;
    throw e.name === 'NotAllowedError' || e.name === 'AbortError' ? Object.assign(new Error(quick ? 'Tap the button once more.' : "That didn't finish. Try again."), { cancelled: !quick, quick }) : e.name === 'InvalidStateError' ? new Error('This phone already has your passkey.') : e.name === 'NotSupportedError' || e.name === 'ConstraintError' ? new Error('Turn on a screen lock on this phone first, then try again.') : new Error("Your phone couldn't open its passkeys. Try again."); };
  // Asked for before the tap. An iPhone opens its prompt only when nothing has to load in between.
  let early = null;
  const load = path => { const p = NT.api(path + '/options', { method: 'POST' }); p.catch(() => { if (early?.p === p) early = null; }); return { path, p, at: Date.now() }; };
  const options = path => { const e = early?.path === path && Date.now() - early.at < 240e3 ? early : load(path); early = null; return e.p; }; // each works once, for 5 minutes
  const prepare = path => { if (window.PublicKeyCredential) early = load(path); };
  return {
    prepareCreate: () => prepare('/passkey/register'), prepareUse: () => prepare('/passkey'),
    works: () => !!window.PublicKeyCredential && !Help.app,
    // Whether this phone can keep a passkey, which needs a screen lock. When it can't say, assume it can.
    ready: async () => { if (!window.PublicKeyCredential) return false; try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return true; } },
    async create(ticket) {
      const { id, options: o } = await options('/passkey/register');
      const c = await navigator.credentials.create({ publicKey: { ...o, challenge: from(o.challenge), user: { ...o.user, id: from(o.user.id) }, excludeCredentials: [] } }).catch(plain(Date.now()));
      return NT.api('/passkey/register', { body: { id, ticket, response: pack(c, ['attestationObject', 'clientDataJSON']) } });
    },
    async use(ticket) {
      const { id, options: o } = await options('/passkey');
      const c = await navigator.credentials.get({ publicKey: { ...o, challenge: from(o.challenge), allowCredentials: [] } }).catch(plain(Date.now()));
      return NT.api('/passkey/login', { body: { id, ticket, response: pack(c, ['authenticatorData', 'clientDataJSON', 'signature', 'userHandle']) } });
    }
  };
})();
