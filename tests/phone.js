// A pretend phone that makes real passkeys and signs with them, for tests only.
const { generateKeyPairSync, createHash, sign, randomBytes } = require('crypto');
const b64 = b => Buffer.from(b).toString('base64url'), sha = b => createHash('sha256').update(b).digest();
const head = (major, n) => (n < 24 ? Buffer.from([major << 5 | n]) : n < 256 ? Buffer.from([major << 5 | 24, n]) : Buffer.from([major << 5 | 25, n >> 8, n & 255]));
const bytes = b => Buffer.concat([head(2, b.length), b]), str = s => Buffer.concat([head(3, s.length), Buffer.from(s)]);
module.exports = function phone(origin, rpID) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), id = randomBytes(16), jwk = publicKey.export({ format: 'jwk' });
  let count = 0;
  const client = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const auth = (flags, extra = Buffer.alloc(0)) => { const c = Buffer.alloc(4); c.writeUInt32BE(++count); return Buffer.concat([sha(rpID), Buffer.from([flags]), c, extra]); };
  return {
    id: b64(id),
    create(o) {
      const key = Buffer.concat([Buffer.from([0xa5, 1, 2, 3, 0x26, 0x20, 1, 0x21]), bytes(Buffer.from(jwk.x, 'base64url')), Buffer.from([0x22]), bytes(Buffer.from(jwk.y, 'base64url'))]);
      const data = auth(0x45, Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, key]));
      const att = Buffer.concat([head(5, 3), str('fmt'), str('none'), str('attStmt'), head(5, 0), str('authData'), bytes(data)]);
      return { id: b64(id), rawId: b64(id), type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: {}, response: { attestationObject: b64(att), clientDataJSON: b64(client('webauthn.create', o.challenge)), transports: ['internal'] } };
    },
    get(o) {
      const data = auth(0x05), cd = client('webauthn.get', o.challenge);
      return { id: b64(id), rawId: b64(id), type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: {}, response: { authenticatorData: b64(data), clientDataJSON: b64(cd), signature: b64(sign('sha256', Buffer.concat([data, sha(cd)]), privateKey)) } };
    }
  };
};
