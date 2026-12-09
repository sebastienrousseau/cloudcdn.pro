// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Passkey (WebAuthn) verification for both the admin dashboard and the
 * account sign-in, through @simplewebauthn/server. On top of the
 * signature it checks the relying-party ID hash, the user-presence flag,
 * the origin, the ceremony type and that the signature counter never
 * goes backwards; registration verifies the attestation object instead
 * of trusting a public key the browser hands over.
 *
 * Challenges stay the stateless HMAC tokens from passkeys/index.js: the
 * caller passes `isChallengeValid`, which verifies one.
 *
 * Credentials are stored as COSE keys. Keys stored before v0.0.33 are
 * SPKI and are converted when read, so they keep working.
 */

// Loaded on first use: every Pages Function shares one bundle, and only
// the passkey routes need the library evaluated.
const lib = () => import("@simplewebauthn/server");

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// Just enough CBOR for a COSE key: a map of small integers to integers
// or byte strings.
function cborHead(major, n) {
  if (n < 24) return [(major << 5) | n];
  if (n < 256) return [(major << 5) | 24, n];
  return [(major << 5) | 25, n >> 8, n & 0xff];
}
function cborItem(v) {
  if (v instanceof Uint8Array) return [...cborHead(2, v.length), ...v];
  return v >= 0 ? cborHead(0, v) : cborHead(1, -1 - v);
}
function coseMap(entries) {
  return Uint8Array.from([...cborHead(5, entries.length), ...entries.flatMap(([k, v]) => [...cborItem(k), ...cborItem(v)])]);
}

async function spkiJwk(spki, algorithm) {
  try {
    const key = await crypto.subtle.importKey("spki", spki, algorithm, true, ["verify"]);
    return await crypto.subtle.exportKey("jwk", key);
  } catch {
    return null;
  }
}

/** COSE key bytes for a stored key: COSE as is, ES256 or RS256 SPKI converted; null otherwise. */
export async function toCoseKey(bytes) {
  if ((bytes[0] & 0xe0) === 0xa0) return bytes;
  const ec = await spkiJwk(bytes, { name: "ECDSA", namedCurve: "P-256" });
  if (ec) return coseMap([[1, 2], [3, -7], [-1, 1], [-2, fromB64url(ec.x)], [-3, fromB64url(ec.y)]]);
  const rsa = await spkiJwk(bytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" });
  if (rsa) return coseMap([[1, 3], [3, -257], [-1, fromB64url(rsa.n)], [-2, fromB64url(rsa.e)]]);
  return null;
}

/**
 * @returns {Promise<{ ok: true, credentialId: string, publicKeyB64: string, counter: number, transports: string[] }
 *   | { ok: false, reason: string }>}
 */
export async function verifyPasskeyRegistration({ response, isChallengeValid, origin, rpId }) {
  try {
    const { verifyRegistrationResponse } = await lib();
    const v = await verifyRegistrationResponse({
      response, expectedChallenge: isChallengeValid, expectedOrigin: origin, expectedRPID: rpId,
      requireUserVerification: false,
    });
    if (!v.verified) return { ok: false, reason: "registration not verified" };
    const { credential } = v.registrationInfo;
    return {
      ok: true,
      credentialId: credential.id,
      publicKeyB64: b64url(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
    };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}

/**
 * The signature counter an assertion reports (authenticator data bytes
 * 33 to 36), or -1 when the data is too short to hold one.
 */
function assertionCounter(response) {
  try {
    const data = fromB64url(response?.response?.authenticatorData || "");
    return data.length >= 37 ? new DataView(data.buffer).getUint32(33) : -1;
  } catch {
    return -1;
  }
}

/**
 * A reported counter of 0 means the authenticator keeps none (WebAuthn
 * section 6.1.1): synced passkeys always send 0. The stored value is then
 * not compared, and the caller stores 0 back. This also clears the login
 * count the dashboard kept in signCount before v0.0.33, which made those
 * passkeys fail as "counter lower than expected". Any other counter must
 * still go up.
 * @param {{ publicKeyB64: string, counter: number }} stored
 * @returns {Promise<{ ok: true, newCounter: number } | { ok: false, reason: string }>}
 */
export async function verifyPasskeyLogin({ response, isChallengeValid, origin, rpId, stored }) {
  try {
    const publicKey = await toCoseKey(fromB64url(stored.publicKeyB64));
    if (!publicKey) return { ok: false, reason: "stored public key is neither COSE nor SPKI" };
    const { verifyAuthenticationResponse } = await lib();
    const v = await verifyAuthenticationResponse({
      response, expectedChallenge: isChallengeValid, expectedOrigin: origin, expectedRPID: rpId,
      credential: { id: response.id, publicKey, counter: assertionCounter(response) === 0 ? 0 : Number(stored.counter) || 0 },
      requireUserVerification: false,
    });
    return v.verified ? { ok: true, newCounter: v.authenticationInfo.newCounter } : { ok: false, reason: "signature not verified" };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}
