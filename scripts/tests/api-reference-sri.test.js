// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// /api-reference runs Scalar's explorer from jsDelivr. A floating URL
// would run whatever was published last, so the page pins one release,
// the browser checks its bytes (SRI), and the CSP lets scripts load from
// that release's folder only.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { API_REFERENCE_CSP } from '../../functions/_csp.js';

const html = readFileSync(new URL('../../cdn/en/api-reference/index.html', import.meta.url), 'utf8');
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="https:\/\/[^"]+"[^>]*>/g)].map((m) => m[0]);
const attr = (tag, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const SCALAR = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@scalar\/api-reference@\d+\.\d+\.\d+\/dist\/browser\/standalone\.js$/;

describe('Scalar on /api-reference', () => {
  it('loads exactly one third-party script: a pinned Scalar release', () => {
    expect(tags).toHaveLength(1);
    expect(attr(tags[0], 'src')).toMatch(SCALAR);
  });

  it('checks its bytes with a sha384 integrity hash, fetched without credentials', () => {
    expect(attr(tags[0], 'integrity')).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
    expect(attr(tags[0], 'crossorigin')).toBe('anonymous');
  });

  it('allows scripts from that release folder only, not all of jsDelivr', () => {
    const scriptSrc = API_REFERENCE_CSP.split('; ').find((d) => d.startsWith('script-src '));
    const folder = attr(tags[0], 'src').replace(/standalone\.js$/, '');
    expect(scriptSrc.split(' ')).toContain(folder);
    expect(scriptSrc.split(' ')).not.toContain('https://cdn.jsdelivr.net');
  });
});
