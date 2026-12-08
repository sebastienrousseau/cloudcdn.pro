// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Dashboard login page — passkey button handler.
 *
 * Extracted from the LOGIN_HTML template in functions/dashboard/_middleware.js
 * so the page can ship with a strict Content-Security-Policy that does not
 * permit inline <script> blocks (script-src 'self').
 *
 * Served at /dashboard/_login.js, bypassing the dashboard session check —
 * the login page itself is unauthenticated.
 */

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function b64urlToBytes(s) {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}

// The message from a JSON error body: application/json or the API's
// application/problem+json (RFC 9457), `detail` first. Null otherwise.
async function jsonErrorMessage(res) {
  const type = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
  if (!/^application\/(?:[\w.-]+\+)?json/i.test(type)) return null;
  try {
    const body = await res.json();
    return (body && (body.detail || body.error)) || null;
  } catch {
    return null; // malformed JSON: the caller falls back to the status
  }
}

async function readPasskeyError(res, fallback) {
  if (res.status === 403) {
    return 'Passkey sign-in blocked at edge (HTTP 403). Allow POST /api/* and /dashboard/* in Cloudflare WAF rules.';
  }
  return (await jsonErrorMessage(res)) || `${fallback} (HTTP ${res.status}).`;
}

function preparePublicKeyOptions(raw) {
  const options = { ...raw, challenge: b64urlToBytes(raw.challenge) };
  if (Array.isArray(raw.allowCredentials)) {
    options.allowCredentials = raw.allowCredentials.map(c => ({
      ...c, id: b64urlToBytes(c.id),
    }));
  }
  return options;
}

// The PublicKeyCredential as JSON (WebAuthn Level 3 toJSON shape); the
// server verifies the whole assertion, challenge included.
function buildAssertionPayload(credential) {
  const r = credential.response;
  return {
    response: {
      id: credential.id,
      rawId: b64url(credential.rawId),
      type: credential.type,
      clientExtensionResults: credential.getClientExtensionResults ? credential.getClientExtensionResults() : {},
      response: {
        authenticatorData: b64url(r.authenticatorData),
        signature: b64url(r.signature),
        clientDataJSON: b64url(r.clientDataJSON),
        userHandle: r.userHandle ? b64url(r.userHandle) : undefined,
      },
    },
  };
}

async function loginWithPasskey() {
  try {
    const beginRes = await fetch('/api/passkeys/auth/begin', { method: 'POST' });
    if (!beginRes.ok) {
      alert(await readPasskeyError(beginRes, 'Passkey sign-in unavailable'));
      return;
    }
    const rawOptions = await beginRes.json();
    if (Array.isArray(rawOptions.allowCredentials) && rawOptions.allowCredentials.length === 0) {
      alert('No passkeys registered.');
      return;
    }
    const credential = await navigator.credentials.get({
      publicKey: preparePublicKeyOptions(rawOptions),
    });
    const completeRes = await fetch('/api/passkeys/auth/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildAssertionPayload(credential)),
    });
    if (completeRes.ok) {
      window.location.href = '/dashboard/';
    } else {
      alert(await readPasskeyError(completeRes, 'Passkey authentication failed'));
    }
  } catch (e) {
    if (e.name !== 'NotAllowedError') alert('Passkey error: ' + e.message);
  }
}

function bindPasskeyButton(doc = document) {
  const btn = doc.getElementById('passkey-btn');
  if (btn) btn.addEventListener('click', loginWithPasskey);
}

globalThis.__cloudcdnPasskeyLogin = {
  b64url,
  b64urlToBytes,
  readPasskeyError,
  preparePublicKeyOptions,
  buildAssertionPayload,
  loginWithPasskey,
  bindPasskeyButton,
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => bindPasskeyButton(document));
}
