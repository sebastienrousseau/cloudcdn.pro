// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const specPath = path.join(process.cwd(), 'cdn', 'en', 'api-reference', 'openapi.json');
const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8'));


describe('OpenAPI Spec — Completeness', () => {
  it('is valid OpenAPI 3.1', () => {
    expect(spec.openapi).toBe('3.1.0');
  });

  it('has required info fields', () => {
    expect(spec.info.title).toBeTruthy();
    expect(spec.info.version).toBeTruthy();
    expect(spec.info.description).toBeTruthy();
    // A reachable contact: an email only if that inbox receives mail.
    expect(spec.info.contact?.email || spec.info.contact?.url).toBeTruthy();
    expect(spec.info.license?.name).toBe('MIT');
    expect(spec.info['x-logo']?.url).toBeTruthy();
  });

  it('has multiple server entries', () => {
    expect(spec.servers.length).toBeGreaterThanOrEqual(2);
    expect(spec.servers[0].url).toBe('https://cloudcdn.pro');
    expect(spec.servers.find(s => s.url.includes('localhost'))).toBeTruthy();
  });

  it('has tag groups for product organization', () => {
    expect(spec['x-tagGroups']).toBeDefined();
    expect(spec['x-tagGroups'].length).toBe(4);
    const allTags = spec['x-tagGroups'].flatMap(g => g.tags);
    expect(allTags).toContain('Storage');
    expect(allTags).toContain('Core');
    expect(allTags).toContain('Assets');
    expect(allTags).toContain('Insights');
    expect(allTags).toContain('Delivery');
    expect(allTags).toContain('AI');
    expect(allTags).toContain('Auth');
    expect(allTags).toContain('Webhooks');
    expect(allTags).toContain('Operations');
  });
});

describe('OpenAPI Spec — Every endpoint has documentation', () => {
  const endpoints = [];
  for (const [pathStr, methods] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (method === 'options') continue;
      endpoints.push({ path: pathStr, method, op });
    }
  }

  it('has at least 20 documented endpoints', () => {
    expect(endpoints.length).toBeGreaterThanOrEqual(20);
  });

  for (const { path: p, method, op } of endpoints) {
    const label = `${method.toUpperCase()} ${p}`;

    it(`${label} has a summary`, () => {
      expect(op.summary).toBeTruthy();
    });

    it(`${label} has a description`, () => {
      expect(op.description).toBeTruthy();
    });

    it(`${label} has at least one response`, () => {
      expect(Object.keys(op.responses).length).toBeGreaterThan(0);
    });

    it(`${label} has a tag`, () => {
      expect(op.tags?.length).toBeGreaterThan(0);
    });

    it(`${label} has operationId`, () => {
      expect(op.operationId).toBeTruthy();
    });
  }
});

describe('OpenAPI Spec — Schemas', () => {
  const schemas = Object.entries(spec.components?.schemas || {});

  it('has at least 20 schemas', () => {
    expect(schemas.length).toBeGreaterThanOrEqual(20);
  });

  for (const [name, schema] of schemas) {
    it(`schema "${name}" has a description`, () => {
      expect(schema.description).toBeTruthy();
    });

    it(`schema "${name}" has properties or is a valid type`, () => {
      const hasProps = schema.properties || schema.type || schema.allOf || schema.oneOf || schema.items;
      expect(hasProps).toBeTruthy();
    });
  }
});

describe('OpenAPI Spec — Security Schemes', () => {
  const schemes = spec.components?.securitySchemes || {};

  it('has AccountKey scheme', () => {
    expect(schemes.AccountKey).toBeDefined();
    expect(schemes.AccountKey.type).toBe('apiKey');
    expect(schemes.AccountKey.in).toBe('header');
  });

  it('has AccessKey scheme', () => {
    expect(schemes.AccessKey).toBeDefined();
    expect(schemes.AccessKey.type).toBe('apiKey');
    expect(schemes.AccessKey.in).toBe('header');
  });

  it('every authenticated endpoint references a security scheme', () => {
    for (const methods of Object.values(spec.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        if (method === 'options') continue;
        // Public endpoints explicitly set security: []
        // Authenticated endpoints must have security defined or inherit global
        if (op.security && op.security.length === 0) continue; // public
        if (!op.security) continue; // inherits global or has no auth
        for (const secReq of op.security) {
          const schemeName = Object.keys(secReq)[0];
          expect(schemes[schemeName]).toBeDefined();
        }
      }
    }
  });
});

describe('OpenAPI Spec — Code Samples', () => {
  it('has x-codeSamples on key endpoints', () => {
    const withSamples = [];
    for (const [p, methods] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        if (op['x-codeSamples']) withSamples.push(`${method.toUpperCase()} ${p}`);
      }
    }
    expect(withSamples.length).toBeGreaterThanOrEqual(5);
  });

  it('code samples have curl, javascript, and python', () => {
    for (const methods of Object.values(spec.paths)) {
      for (const op of Object.values(methods)) {
        const samples = op['x-codeSamples'];
        if (!samples) continue;
        const langs = samples.map(s => s.lang.toLowerCase());
        expect(langs).toContain('curl');
        expect(langs).toContain('javascript');
        expect(langs).toContain('python');
      }
    }
  });
});

// Spec-to-code matching (both directions, every operation) lives in
// spec-sync.test.js.
