// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * A software WebAuthn authenticator for tests: an ES256 key pair that
 * produces registration (fmt "none") and authentication responses in the
 * JSON shape browsers return from PublicKeyCredential.toJSON().
 */

const enc = new TextEncoder();

export const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Minimal CBOR: unsigned/negative ints, byte and text strings, maps.
function head(major, n) {
  if (n < 24) return Uint8Array.of((major << 5) | n);
  if (n < 256) return Uint8Array.of((major << 5) | 24, n);
  return Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff);
}
export function cbor(v) {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') { const b = enc.encode(v); return concat(head(3, b.length), b); }
  if (v instanceof Uint8Array) return concat(head(2, v.length), v);
  const entries = v instanceof Map ? [...v] : Object.entries(v);
  return concat(head(5, entries.length), ...entries.flatMap(([k, x]) => [cbor(k), cbor(x)]));
}

const UP = 0x01;
const UV = 0x04;
const AT = 0x40;

export async function softAuthenticator({ rpId = 'cloudcdn.pro', origin = `https://${rpId}` } = {}) {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey));
  const credentialId = crypto.getRandomValues(new Uint8Array(16));
  const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, fromB64url(jwk.x)], [-3, fromB64url(jwk.y)]]));
  const rpIdHash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(rpId)));
  let counter = 0;

  const authData = (flags, extra = new Uint8Array()) =>
    concat(rpIdHash, Uint8Array.of(flags), Uint8Array.of(counter >>> 24, counter >>> 16 & 0xff, counter >>> 8 & 0xff, counter & 0xff), extra);
  const clientData = (type, challenge, o = origin) => enc.encode(JSON.stringify({ type, challenge, origin: o }));

  return {
    id: b64url(credentialId),
    spkiB64: b64url(spki),
    coseB64: b64url(cose),
    setCounter(n) { counter = n; },

    register(challenge, { flags = UP | UV, origin: o } = {}) {
      const attested = concat(new Uint8Array(16), Uint8Array.of(0, credentialId.length), credentialId, cose);
      const attestationObject = cbor({ fmt: 'none', attStmt: new Map(), authData: authData(flags | AT, attested) });
      return {
        id: b64url(credentialId), rawId: b64url(credentialId), type: 'public-key',
        clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: {
          clientDataJSON: b64url(clientData('webauthn.create', challenge, o)),
          attestationObject: b64url(attestationObject),
          transports: ['internal'],
        },
      };
    },

    async login(challenge, { flags = UP | UV, origin: o } = {}) {
      const ad = authData(flags);
      const cd = clientData('webauthn.get', challenge, o);
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', cd));
      const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, concat(ad, hash)));
      return {
        id: b64url(credentialId), rawId: b64url(credentialId), type: 'public-key',
        clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64url(cd), authenticatorData: b64url(ad), signature: b64url(derSignature(raw)) },
      };
    },
  };
}

// One DER INTEGER: leading zeros dropped, a zero added back if the top
// bit is set so it stays positive.
function stripZeros(bytes) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  return bytes.slice(i);
}
function derInt(bytes) {
  const v = stripZeros(bytes);
  const body = v[0] & 0x80 ? concat(Uint8Array.of(0), v) : v;
  return concat(Uint8Array.of(0x02, body.length), body);
}

// WebAuthn ES256 signatures are DER; WebCrypto returns raw r||s.
function derSignature(raw) {
  const body = concat(derInt(raw.slice(0, 32)), derInt(raw.slice(32)));
  return concat(Uint8Array.of(0x30, body.length), body);
}
