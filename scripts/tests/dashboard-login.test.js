// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function loadLoginScript(withDom = false) {
  let domLoadedHandler = null;
  if (withDom) {
    vi.stubGlobal('document', {
      addEventListener: vi.fn((ev, cb) => {
        if (ev === 'DOMContentLoaded') domLoadedHandler = cb;
      }),
      getElementById: vi.fn(() => ({ addEventListener: vi.fn() })),
    });
  } else {
    vi.stubGlobal('document', undefined);
  }
  vi.resetModules();
  await import('../../cdn/en/dashboard/_login.js');
  if (domLoadedHandler) domLoadedHandler();
  return globalThis.__cloudcdnPasskeyLogin;
}

describe('dashboard passkey login handler (_login.js)', () => {
  it('registers DOMContentLoaded listener when document is defined and tolerates missing button', async () => {
    const api = await loadLoginScript(true);
    expect(globalThis.document.addEventListener).toHaveBeenCalledWith(
      'DOMContentLoaded',
      expect.any(Function)
    );
    const emptyDoc = { getElementById: vi.fn(() => null) };
    expect(() => api.bindPasskeyButton(emptyDoc)).not.toThrow();
  });

  it('round-trips base64url encoding and prepares allowCredentials options', async () => {
    const api = await loadLoginScript(false);
    const encoded = api.b64url(new Uint8Array([251, 255, 0, 1]));
    expect(encoded).toBe('-_8AAQ');
    expect(Array.from(api.b64urlToBytes(encoded))).toEqual([251, 255, 0, 1]);

    const withCreds = api.preparePublicKeyOptions({
      challenge: encoded,
      allowCredentials: [{ type: 'public-key', id: encoded }],
    });
    expect(Array.from(withCreds.challenge)).toEqual([251, 255, 0, 1]);
    expect(Array.from(withCreds.allowCredentials[0].id)).toEqual([251, 255, 0, 1]);

    const withoutCreds = api.preparePublicKeyOptions({ challenge: encoded });
    expect(withoutCreds.allowCredentials).toBeUndefined();
  });

  it('surfaces actionable WAF 403, JSON error bodies, and fallback HTTP status codes', async () => {
    const api = await loadLoginScript(false);

    const waf403 = {
      status: 403,
      headers: new Headers({ 'content-type': 'text/html; charset=UTF-8' }),
    };
    expect(await api.readPasskeyError(waf403, 'Passkey sign-in unavailable')).toContain(
      'HTTP 403'
    );

    const json503 = new Response(JSON.stringify({ error: 'Challenge secret not configured.' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
    expect(await api.readPasskeyError(json503, 'Passkey sign-in unavailable')).toBe(
      'Challenge secret not configured.'
    );

    const problem401 = new Response(JSON.stringify({
      type: 'about:blank', title: 'Unauthorized', status: 401,
      detail: 'Assertion verification failed. (counter went backwards)', error: 'Assertion verification failed.',
    }), { status: 401, headers: { 'content-type': 'application/problem+json' } });
    expect(await api.readPasskeyError(problem401, 'Passkey authentication failed')).toBe(
      'Assertion verification failed. (counter went backwards)'
    );

    const badJson500 = {
      status: 500,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => {
        throw new Error('bad json');
      },
    };
    expect(await api.readPasskeyError(badJson500, 'Passkey sign-in unavailable')).toBe(
      'Passkey sign-in unavailable (HTTP 500).'
    );

    const emptyJson502 = new Response(JSON.stringify({}), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });
    expect(await api.readPasskeyError(emptyJson502, 'Passkey sign-in unavailable')).toBe(
      'Passkey sign-in unavailable (HTTP 502).'
    );

    const noHeaders = { status: 504 };
    expect(await api.readPasskeyError(noHeaders, 'Passkey sign-in unavailable')).toBe(
      'Passkey sign-in unavailable (HTTP 504).'
    );
  });

  it('alerts WAF 403 instead of claiming no passkeys registered when auth/begin fails', async () => {
    const api = await loadLoginScript(false);
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Blocked', { status: 403 })));

    await api.loginWithPasskey();
    expect(alertSpy).toHaveBeenCalledOnce();
    expect(alertSpy.mock.calls[0][0]).toContain('HTTP 403');
    expect(alertSpy.mock.calls[0][0]).not.toBe('No passkeys registered.');
  });

  it('alerts No passkeys registered only when auth/begin returns 200 with empty allowCredentials', async () => {
    const api = await loadLoginScript(false);
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ challenge: 'AQID', allowCredentials: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      )
    );

    await api.loginWithPasskey();
    expect(alertSpy).toHaveBeenCalledWith('No passkeys registered.');
  });

  it('completes WebAuthn assertion and redirects on success or alerts error on failure', async () => {
    const api = await loadLoginScript(false);
    const alertSpy = vi.fn();
    const win = { location: { href: '/dashboard/login' } };
    vi.stubGlobal('alert', alertSpy);
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', {
      credentials: {
        get: vi.fn(async () => ({
          id: 'cred-1',
          type: 'public-key',
          rawId: new Uint8Array([1, 2, 3]).buffer,
          response: {
            authenticatorData: new Uint8Array([4, 5]).buffer,
            signature: new Uint8Array([6, 7]).buffer,
            clientDataJSON: new Uint8Array([8, 9]).buffer,
          },
        })),
      },
    });

    let completeStatus = 200;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/auth/begin')) {
          return new Response(
            JSON.stringify({
              challenge: 'AQID',
              allowCredentials: [{ type: 'public-key', id: 'AQID' }],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ error: 'Invalid or expired challenge.' }), {
          status: completeStatus,
          headers: { 'content-type': 'application/json' },
        });
      })
    );

    await api.loginWithPasskey();
    expect(win.location.href).toBe('/dashboard/');
    // The server gets the PublicKeyCredential JSON, not loose fields.
    const sent = JSON.parse(fetch.mock.calls[1][1].body);
    expect(sent).toEqual({ response: {
      id: 'cred-1', rawId: 'AQID', type: 'public-key', clientExtensionResults: {},
      response: { authenticatorData: 'BAU', signature: 'Bgc', clientDataJSON: 'CAk' },
    } });

    completeStatus = 400;
    await api.loginWithPasskey();
    expect(alertSpy).toHaveBeenCalledWith('Invalid or expired challenge.');
  });

  it('ignores NotAllowedError user cancellation and alerts unexpected WebAuthn errors', async () => {
    const api = await loadLoginScript(false);
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const cancel = new Error('The operation was aborted.');
        cancel.name = 'NotAllowedError';
        throw cancel;
      })
    );

    await api.loginWithPasskey();
    expect(alertSpy).not.toHaveBeenCalled();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network unreachable');
      })
    );
    await api.loginWithPasskey();
    expect(alertSpy).toHaveBeenCalledWith('Passkey error: Network unreachable');
  });
});
