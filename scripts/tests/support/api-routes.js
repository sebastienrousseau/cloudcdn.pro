// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * The routes Pages Functions serves under functions/api/, read from the
 * file tree the way Pages routes them, for checking the OpenAPI spec
 * against the code in both directions.
 *
 *   foo.js / foo/index.js   literal segment
 *   [name].js, [name]/      one segment (a path parameter)
 *   [[name]].js             zero or more segments (a catch-all)
 *
 * A file's methods come from its exports (declared or re-exported):
 * onRequestGet and friends, and a bare onRequest (any method). An
 * index.js beside a [[name]].js catch-all is that catch-all's
 * zero-segment case: both share one dispatcher, so the index is
 * documented through the sub-paths too.
 */
import fs from 'fs';
import path from 'path';

const EXPORT_RE = /export\s+(?:async\s+)?(?:function|const)\s+onRequest(Get|Post|Put|Patch|Delete|Head)?\b/g;
const REEXPORT_RE = /export\s*\{([^}]*)\}\s*from/g;
const HANDLER_RE = /(?:^|\sas\s)onRequest(Get|Post|Put|Patch|Delete|Head)?$/;

function segmentFor(name) {
  const rest = /^\[\[([^\]]+)\]\]$/.exec(name);
  if (rest) return { kind: 'rest', name: rest[1] };
  const one = /^\[([^\]]+)\]$/.exec(name);
  if (one) return { kind: 'param', name: one[1] };
  return { kind: 'lit', name };
}

function reexportedMethods(src) {
  const names = [...src.matchAll(REEXPORT_RE)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
  return names.map((n) => HANDLER_RE.exec(n)).filter(Boolean);
}

function methodsOf(file) {
  const src = fs.readFileSync(file, 'utf8');
  return [...src.matchAll(EXPORT_RE), ...reexportedMethods(src)].map((m) => (m[1] || 'ANY').toUpperCase());
}

function catchAllIn(entries) {
  const rest = entries.find((e) => e.isFile() && /^\[\[[^\]]+\]\]\.js$/.test(e.name));
  return rest ? segmentFor(rest.name.slice(0, -3)) : null;
}

function routesInFile(full, segments) {
  return methodsOf(full).map((method) => ({ method, segments, file: full }));
}

/** Every (method, route) under `dir`, skipping `_`-prefixed files and folders. */
export function scanRoutes(dir, segments = [{ kind: 'lit', name: 'api' }]) {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const rest = catchAllIn(entries);
  const indexSegments = rest ? [...segments, rest] : segments;
  for (const entry of entries) {
    if (entry.name.startsWith('_')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...scanRoutes(full, [...segments, segmentFor(entry.name)]));
    } else if (entry.name.endsWith('.js')) {
      const name = entry.name.slice(0, -3);
      out.push(...routesInFile(full, name === 'index' ? indexSegments : [...segments, segmentFor(name)]));
    }
  }
  return out;
}

/** The route as an OpenAPI-style template, for messages. */
export function routeLabel(route) {
  const parts = route.segments.map((s) => (s.kind === 'lit' ? s.name : `{${s.name}}`));
  return `${route.method} /${parts.join('/')}`;
}

function segmentMatches(seg, part) {
  if (seg.kind === 'lit') return seg.name === part;
  return part !== '';
}

/** Does the route serve this concrete or templated path ("/api/a/{id}")? */
export function routeMatchesPath(route, specPath) {
  const parts = specPath.replace(/^\//, '').split('/');
  const segs = route.segments;
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].kind === 'rest') return true;
    if (i >= parts.length || !segmentMatches(segs[i], parts[i])) return false;
  }
  return parts.length === segs.length;
}

function methodServes(routeMethod, specMethod) {
  return routeMethod === 'ANY' || routeMethod === specMethod;
}

/**
 * Documented operations a route accounts for: those whose path it serves
 * with its method. A HEAD route is accounted for by a documented GET too
 * (RFC 9110: HEAD is GET without the body).
 */
export function documentedFor(route, specOps) {
  return specOps.filter((op) => routeMatchesPath(route, op.path)
    && (methodServes(route.method, op.method) || (route.method === 'HEAD' && op.method === 'GET')));
}

/** The OpenAPI operations as { method, path } (OPTIONS left out). */
export function specOperations(spec) {
  const ops = [];
  for (const [p, methods] of Object.entries(spec.paths)) {
    for (const method of Object.keys(methods)) {
      if (method !== 'options' && method !== 'parameters') ops.push({ method: method.toUpperCase(), path: p });
    }
  }
  return ops;
}

/** Is a documented operation served by some route? */
export function isImplemented(op, routes) {
  return routes.some((r) => methodServes(r.method, op.method) && routeMatchesPath(r, op.path));
}
