// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const specPath = path.join(process.cwd(), 'cdn', 'en', 'api-reference', 'openapi.json');
const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8'));

describe('Scalar DX — Zero Dead Ends', () => {
  const endpoints = [];
  for (const [pathStr, methods] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (method === 'options') continue;
      endpoints.push({ path: pathStr, method, op, label: `${method.toUpperCase()} ${pathStr}` });
    }
  }

  // A standard response a route cannot send is listed, with the reason,
  // in x-omitted-responses instead of being documented falsely.
  const documentsOrOmits = (op, code) => {
    if (op.responses[code]) return true;
    const reason = op['x-omitted-responses']?.[code];
    return typeof reason === 'string' && reason.length > 20;
  };

  describe('every endpoint has standard error responses', () => {
    for (const { label, op } of endpoints) {
      it(`${label} has 400 response`, () => {
        expect(documentsOrOmits(op, '400')).toBe(true);
        if (op.responses['400']) expect(op.responses['400'].description).toBeTruthy();
      });

      it(`${label} has 429 response`, () => {
        expect(documentsOrOmits(op, '429')).toBe(true);
      });

      it(`${label} has 500 response`, () => {
        expect(op.responses['500']).toBeDefined();
      });
    }
  });

  it('no response is both documented and listed as omitted', () => {
    for (const { label, op } of endpoints) {
      for (const code of Object.keys(op['x-omitted-responses'] || {})) {
        expect(op.responses[code], `${label} → ${code}`).toBeUndefined();
      }
    }
  });

  describe('authenticated endpoints have 401 response', () => {
    for (const { label, op } of endpoints) {
      if (op.security && op.security.length > 0) {
        it(`${label} has 401 response`, () => {
          expect(op.responses['401']).toBeDefined();
        });
      }
    }
  });

  describe('write endpoints have 502 response', () => {
    for (const { label, method, op } of endpoints) {
      if (['put', 'post', 'delete'].includes(method) && op.responses) {
        it(`${label} has 502 response`, () => {
          expect(documentsOrOmits(op, '502')).toBe(true);
        });
      }
    }
  });

  // RFC 9457: errors are application/problem+json (the middleware sends
  // every /api/* error that way), each with an example carrying the
  // problem members.
  describe('every error response is a documented problem', () => {
    for (const { label, op } of endpoints) {
      for (const [code, resp] of Object.entries(op.responses)) {
        if (parseInt(code) < 400 || !resp.content) continue;
        it(`${label} → ${code} is application/problem+json with a problem example`, () => {
          expect(resp.content['application/json']).toBeUndefined();
          const media = resp.content['application/problem+json'];
          expect(media).toBeDefined();
          expect(media.schema.allOf[0].$ref).toBe('#/components/schemas/Problem');
          const examples = [media.example, ...Object.values(media.examples || {}).map((e) => e.value)].filter(Boolean);
          expect(examples.length).toBeGreaterThan(0);
          for (const example of examples) {
            expect(example).toMatchObject({ title: expect.any(String), status: parseInt(code), detail: expect.any(String) });
            expect(example.type).toMatch(/^(about:blank|https:\/\/cloudcdn\.pro\/problems\/[a-z0-9-]+)$/);
            expect(example.instance).toMatch(/^urn:cloudcdn:trace:[0-9a-f]{32}$/);
          }
        });
      }
    }
  });
});

describe('Scalar DX — Client Library Downloads', () => {
  const clientDir = path.join(process.cwd(), 'cdn', 'en', 'api-reference', 'clients');

  for (const file of ['javascript.js', 'typescript.ts', 'python.py', 'curl.sh']) {
    it(`${file} exists and is non-empty`, () => {
      const filePath = path.join(clientDir, file);
      expect(fs.existsSync(filePath)).toBe(true);
      expect(fs.statSync(filePath).size).toBeGreaterThan(100);
    });
  }
});

describe('Scalar DX — Spec Quality', () => {
  it('servers include both production and local dev', () => {
    expect(spec.servers.find(s => s.url === 'https://cloudcdn.pro')).toBeDefined();
    expect(spec.servers.find(s => s.url.includes('localhost'))).toBeDefined();
  });

  it('has x-tagGroups for Scalar sidebar grouping', () => {
    expect(spec['x-tagGroups']).toBeDefined();
    expect(spec['x-tagGroups'].length).toBeGreaterThanOrEqual(3);
  });

  it('has x-codeSamples on at least 5 endpoints', () => {
    let count = 0;
    for (const methods of Object.values(spec.paths)) {
      for (const op of Object.values(methods)) {
        if (op['x-codeSamples']) count++;
      }
    }
    expect(count).toBeGreaterThanOrEqual(5);
  });

  it('ErrorResponse schema is fully typed', () => {
    const err = spec.components.schemas.ErrorResponse;
    expect(err).toBeDefined();
    expect(err.properties.HttpCode).toBeDefined();
    expect(err.properties.Message).toBeDefined();
    expect(err.required).toContain('HttpCode');
    expect(err.required).toContain('Message');
  });

  it('info.description contains Client Libraries section', () => {
    expect(spec.info.description).toContain('Client Libraries');
    expect(spec.info.description).toContain('JavaScript');
    expect(spec.info.description).toContain('TypeScript');
    expect(spec.info.description).toContain('Python');
    expect(spec.info.description).toContain('cURL');
  });

  it('info.description contains Authentication section', () => {
    expect(spec.info.description).toContain('Authentication');
    expect(spec.info.description).toContain('AccessKey');
    expect(spec.info.description).toContain('AccountKey');
  });

  it('info.description contains Rate Limits section', () => {
    expect(spec.info.description).toContain('Rate Limits');
  });

  it('total response codes >= 150 (full coverage)', () => {
    let total = 0;
    for (const methods of Object.values(spec.paths)) {
      for (const op of Object.values(methods)) {
        if (op.responses) total += Object.keys(op.responses).length;
      }
    }
    expect(total).toBeGreaterThanOrEqual(150);
  });
});
