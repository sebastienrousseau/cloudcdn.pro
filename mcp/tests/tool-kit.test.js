// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, afterEach } from 'vitest';
import {
  READ, CREATE, UPDATE, DELETE, PURGE,
  op, dataResult, errorResult, redactSecrets, writesAllowed, UNTRUSTED_NOTE,
} from '../lib/tool-kit.js';

afterEach(() => {
  delete process.env.CLOUDCDN_MCP_ALLOW_WRITES;
});

describe('annotation presets', () => {
  it('mark reads as read-only, idempotent and non-destructive', () => {
    expect(READ).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  });

  it('mark every mutation preset as not read-only', () => {
    for (const preset of [CREATE, UPDATE, DELETE, PURGE]) {
      expect(preset.readOnlyHint).toBe(false);
      expect(typeof preset.destructiveHint).toBe('boolean');
      expect(typeof preset.idempotentHint).toBe('boolean');
      expect(preset.openWorldHint).toBe(false);
    }
    expect(DELETE.destructiveHint).toBe(true);
    expect(CREATE.idempotentHint).toBe(false);
  });
});

describe('writesAllowed', () => {
  it('is false unless CLOUDCDN_MCP_ALLOW_WRITES is exactly 1', () => {
    expect(writesAllowed()).toBe(false);
    process.env.CLOUDCDN_MCP_ALLOW_WRITES = 'true';
    expect(writesAllowed()).toBe(false);
    process.env.CLOUDCDN_MCP_ALLOW_WRITES = '1';
    expect(writesAllowed()).toBe(true);
  });
});

describe('dataResult', () => {
  it('prefixes remote data with an untrusted-data note', () => {
    const out = dataResult({ ok: true, status: 200, data: { a: 1 } });
    expect(out.isError).toBeUndefined();
    const [first, ...rest] = out.content[0].text.split('\n');
    expect(first).toBe(UNTRUSTED_NOTE);
    expect(JSON.parse(rest.join('\n'))).toEqual({ a: 1 });
  });

  it('flags HTTP failures with isError and the status', () => {
    const out = dataResult({ ok: false, status: 401, data: { Message: 'nope' } });
    expect(out.isError).toBe(true);
    expect(out.content[0].text).toMatch(/^Error: CloudCDN API returned HTTP 401\./);
    expect(out.content[0].text).toContain(UNTRUSTED_NOTE);
  });

  it('redacts secret-bearing fields', () => {
    const out = dataResult({ ok: true, status: 201, data: { Token: { id: 't1', secret: 'cdnsk_abc' } } });
    expect(out.content[0].text).not.toContain('cdnsk_abc');
    expect(out.content[0].text).toContain('[REDACTED]');
  });
});

describe('redactSecrets', () => {
  it('walks arrays and nested objects', () => {
    expect(redactSecrets([{ password: 'p', ok: 1, nested: { secretCiphertext: 'x', secretIv: 'y' } }, 'plain', null]))
      .toEqual([{ password: '[REDACTED]', ok: 1, nested: { secretCiphertext: '[REDACTED]', secretIv: '[REDACTED]' } }, 'plain', null]);
  });
});

describe('errorResult', () => {
  it('builds an isError text result', () => {
    expect(errorResult('boom')).toEqual({ content: [{ type: 'text', text: 'boom' }], isError: true });
  });
});

describe('op', () => {
  it('returns the annotations and a handler formatting the API result', async () => {
    const [annotations, handler] = op(READ, async ({ x }) => ({ ok: true, status: 200, data: { x } }));
    expect(annotations).toBe(READ);
    const out = await handler({ x: 2 });
    expect(out.content[0].text).toContain('"x": 2');
  });

  it('passes a ready-made tool result through untouched', async () => {
    const ready = { content: [{ type: 'text', text: 'hi' }] };
    const [, handler] = op(READ, async () => ready);
    expect(await handler({})).toBe(ready);
  });

  it('turns a thrown error into an isError result', async () => {
    const [, handler] = op(READ, async () => { throw new Error('timeout'); });
    const out = await handler({});
    expect(out.isError).toBe(true);
    expect(out.content[0].text).toMatch(/timeout/);
  });

  it('refuses mutations by default without calling the API', async () => {
    let called = false;
    const [, handler] = op(DELETE, async () => { called = true; return { ok: true, status: 200, data: {} }; });
    const out = await handler({});
    expect(called).toBe(false);
    expect(out.isError).toBe(true);
    expect(out.content[0].text).toMatch(/CLOUDCDN_MCP_ALLOW_WRITES=1/);
  });

  it('runs mutations once writes are enabled', async () => {
    process.env.CLOUDCDN_MCP_ALLOW_WRITES = '1';
    const [, handler] = op(CREATE, async () => ({ ok: true, status: 201, data: { id: 'n' } }));
    const out = await handler({});
    expect(out.isError).toBeUndefined();
  });
});
