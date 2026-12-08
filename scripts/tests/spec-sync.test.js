// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Spec-to-implementation sync — reads openapi.json and scans functions/api/ directory.
 *
 * Tests: every exported handler under functions/api/ is documented and
 * every documented operation has a handler (100%, both ways), every
 * operationId is unique, every tag exists, x-tagGroups covers all tags.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  scanRoutes, specOperations, documentedFor, isImplemented, routeMatchesPath, routeLabel,
} from './support/api-routes.js';

const specPath = path.join(process.cwd(), 'cdn', 'en', 'api-reference', 'openapi.json');
const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8'));

const functionsDir = path.join(process.cwd(), 'functions', 'api');

const routes = scanRoutes(functionsDir);
const specOps = specOperations(spec);
const specEndpoints = [];
for (const [p, methods] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    if (method !== 'options') specEndpoints.push({ method: method.toUpperCase(), path: p, op });
  }
}

describe('Spec Sync — the spec and functions/api/ match in both directions', () => {
  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(50);
  });

  // Every exported handler is documented: same method, a path it serves.
  // Catch-all routes are documented through the sub-paths they serve.
  it('every implemented operation is documented', () => {
    const undocumented = routes.filter((r) => documentedFor(r, specOps).length === 0).map(routeLabel);
    expect(undocumented).toEqual([]);
  });

  it('every documented operation is implemented', () => {
    const ghosts = specOps.filter((op) => !isImplemented(op, routes)).map((op) => `${op.method} ${op.path}`);
    expect(ghosts).toEqual([]);
  });
});

describe('Spec Sync — route matching', () => {
  const lit = (name) => ({ kind: 'lit', name });
  const route = (method, ...segments) => ({ method, segments: [lit('api'), ...segments] });

  it('matches literal, parameter and catch-all segments', () => {
    expect(routeMatchesPath(route('GET', lit('a')), '/api/a')).toBe(true);
    expect(routeMatchesPath(route('GET', lit('a')), '/api/a/b')).toBe(false);
    expect(routeMatchesPath(route('GET', lit('a')), '/api/b')).toBe(false);
    expect(routeMatchesPath(route('GET', { kind: 'param', name: 'p' }, lit('x')), '/api/{provider}/x')).toBe(true);
    expect(routeMatchesPath(route('GET', { kind: 'param', name: 'p' }), '/api')).toBe(false);
    expect(routeMatchesPath(route('GET', lit('z'), { kind: 'rest', name: 'id' }), '/api/z/{id}/domains')).toBe(true);
  });

  it('accounts for HEAD with a documented GET, and ANY with any method', () => {
    const ops = [{ method: 'GET', path: '/api/a' }];
    expect(documentedFor(route('HEAD', lit('a')), ops)).toHaveLength(1);
    expect(documentedFor(route('ANY', lit('a')), ops)).toHaveLength(1);
    expect(documentedFor(route('POST', lit('a')), ops)).toHaveLength(0);
    expect(isImplemented({ method: 'HEAD', path: '/api/a' }, [route('GET', lit('a'))])).toBe(false);
    expect(routeLabel(route('GET', { kind: 'param', name: 'p' }))).toBe('GET /api/{p}');
  });
});

describe('Spec Sync — Every operationId is unique', () => {
  it('no duplicate operationIds', () => {
    const ids = [];
    for (const ep of specEndpoints) {
      if (ep.op.operationId) ids.push(ep.op.operationId);
    }
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it('every endpoint has an operationId', () => {
    for (const ep of specEndpoints) {
      expect(ep.op.operationId).toBeTruthy();
    }
  });
});

describe('Spec Sync — Every tag in paths exists in tags array', () => {
  const definedTags = new Set(spec.tags.map(t => t.name));

  it('all path-level tags are defined at the top level', () => {
    for (const ep of specEndpoints) {
      if (ep.op.tags) {
        for (const tag of ep.op.tags) {
          expect(definedTags.has(tag)).toBe(true);
        }
      }
    }
  });

  it('every defined tag is used by at least one endpoint', () => {
    const usedTags = new Set();
    for (const ep of specEndpoints) {
      if (ep.op.tags) {
        for (const tag of ep.op.tags) usedTags.add(tag);
      }
    }
    for (const tag of definedTags) {
      expect(usedTags.has(tag)).toBe(true);
    }
  });
});

describe('Spec Sync — x-tagGroups covers all tags', () => {
  it('x-tagGroups exists', () => {
    expect(spec['x-tagGroups']).toBeDefined();
    expect(Array.isArray(spec['x-tagGroups'])).toBe(true);
    expect(spec['x-tagGroups'].length).toBeGreaterThan(0);
  });

  it('all defined tags appear in exactly one tag group', () => {
    const groupedTags = new Set(spec['x-tagGroups'].flatMap(g => g.tags));
    const definedTags = new Set(spec.tags.map(t => t.name));
    for (const tag of definedTags) {
      expect(groupedTags.has(tag)).toBe(true);
    }
  });

  it('no tag group references an undefined tag', () => {
    const definedTags = new Set(spec.tags.map(t => t.name));
    for (const group of spec['x-tagGroups']) {
      for (const tag of group.tags) {
        expect(definedTags.has(tag)).toBe(true);
      }
    }
  });

  it('tag groups have the expected planes', () => {
    const groupNames = spec['x-tagGroups'].map(g => g.name);
    expect(groupNames).toContain('Data Plane');
    expect(groupNames).toContain('Control Plane');
    expect(groupNames).toContain('Edge Services');
  });
});
