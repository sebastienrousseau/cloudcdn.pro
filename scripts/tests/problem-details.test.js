// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// D-05 / D-04: every /api/* error leaves as one RFC 9457 Problem Details
// body, X-Request-ID is the trace id, and an inbound traceparent is kept.

import { describe, it, expect } from 'vitest';
import { problemize, finishApiResponse, problemSlug, PROBLEM_BASE } from '../../functions/_api_envelope.js';
import { createTrace, parseTraceparent, API_VERSION } from '../../functions/api/_shared.js';
import { onRequest } from '../../functions/_middleware.js';
import * as route from '../../functions/problems/[slug].js';
import { isReservedSlug } from '../../functions/api/_reserved.js';

const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736';
const json = (body, status, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

describe('problemSlug', () => {
  it.each([
    ['InvalidParameter', 'invalid-parameter'],
    ['invalid_input', 'invalid-input'],
    ['RATE_LIMITED', 'rate-limited'],
    ['email exists!', 'email-exists'],
  ])('%s -> %s', (code, slug) => expect(problemSlug(code)).toBe(slug));
});

describe('problemize', () => {
  it('turns the errorResponse shape into a problem and keeps its members', async () => {
    const res = await problemize(json({
      error: { code: 'InvalidParameter', message: 'Bad width.' }, HttpCode: 400, Message: 'Bad width.', requestId: 'random',
    }, 400, { 'Access-Control-Allow-Origin': '*' }), TRACE);
    expect(res.status).toBe(400);
    expect(res.headers.get('Content-Type')).toBe('application/problem+json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(await res.json()).toEqual({
      type: `${PROBLEM_BASE}invalid-parameter`, title: 'Bad Request', status: 400, detail: 'Bad width.',
      instance: `urn:cloudcdn:trace:${TRACE}`,
      error: { code: 'InvalidParameter', message: 'Bad width.' }, HttpCode: 400, Message: 'Bad width.', requestId: TRACE,
    });
  });

  it('handles the auth jsonError shape', async () => {
    const body = await (await problemize(json({ error: { code: 'invalid_input', message: 'Email required.' } }, 400), TRACE)).json();
    expect(body).toMatchObject({ type: `${PROBLEM_BASE}invalid-input`, detail: 'Email required.', error: { code: 'invalid_input' } });
  });

  it('uses about:blank for a bare string error and keeps a separate detail', async () => {
    const body = await (await problemize(json({ error: 'Assertion verification failed.', detail: 'counter went backwards' }, 401), TRACE)).json();
    expect(body).toMatchObject({
      type: 'about:blank', title: 'Unauthorized', status: 401,
      detail: 'Assertion verification failed. (counter went backwards)', error: 'Assertion verification failed.',
    });
  });

  it('falls back to Message, then to the status title', async () => {
    expect((await (await problemize(json({ Message: 'Gone fishing' }, 503), TRACE)).json()).detail).toBe('Gone fishing');
    expect((await (await problemize(json({}, 500), TRACE)).json()).detail).toBe('Internal Server Error');
  });

  it('uses a plain-text body as the detail and ignores an HTML one', async () => {
    const text = await (await problemize(new Response('Not allowed here', { status: 405, headers: { 'Content-Type': 'text/plain' } }), TRACE)).json();
    expect(text).toMatchObject({ title: 'Method Not Allowed', detail: 'Not allowed here' });
    const html = await (await problemize(new Response('<!doctype html><h1>404</h1>', { status: 404, headers: { 'Content-Type': 'text/html' } }), TRACE)).json();
    expect(html).toMatchObject({ type: 'about:blank', title: 'Not Found', detail: 'Not Found' });
  });

  it('treats a malformed JSON body as empty', async () => {
    const res = await problemize(new Response('{oops', { status: 502, headers: { 'Content-Type': 'application/json' } }), TRACE);
    expect(await res.json()).toMatchObject({ title: 'Bad Gateway', detail: 'Bad Gateway' });
  });

  it('turns an empty 404 into a problem', async () => {
    const res = await problemize(new Response(null, { status: 404 }), TRACE);
    expect(res.headers.get('Content-Type')).toBe('application/problem+json');
    expect((await res.json()).status).toBe(404);
  });

  it('sends no body for HEAD', async () => {
    const res = await problemize(new Response(null, { status: 404 }), TRACE, 'HEAD');
    expect(res.headers.get('Content-Type')).toBe('application/problem+json');
    expect(await res.text()).toBe('');
  });

  it('wraps a JSON array or scalar body without spreading it', async () => {
    const body = await (await problemize(json(['x'], 400), TRACE)).json();
    expect(body).toMatchObject({ status: 400, detail: 'Bad Request' });
    expect(body[0]).toBeUndefined();
  });

  it.each([
    ['a success', json({ ok: true }, 200)],
    ['a problem already', new Response('{}', { status: 400, headers: { 'Content-Type': 'application/problem+json' } })],
    ['an encoded body', new Response('x', { status: 500, headers: { 'Content-Encoding': 'gzip' } })],
    ['an oversized body', new Response('x', { status: 500, headers: { 'Content-Length': '70000' } })],
  ])('leaves %s alone', async (_l, res) => {
    expect(await problemize(res, TRACE)).toBe(res);
  });

  it('keeps an unknown status readable', async () => {
    expect((await (await problemize(json({}, 499), TRACE)).json()).title).toBe('Error');
  });
});

describe('finishApiResponse', () => {
  const trace = { traceId: TRACE };

  it('stamps X-Request-ID (the trace id) and X-API-Version on a success', async () => {
    const res = await finishApiResponse(json({ ok: true }, 200, { 'X-Request-ID': 'random' }), trace, 'GET');
    expect(res.headers.get('X-Request-ID')).toBe(TRACE);
    expect(res.headers.get('X-API-Version')).toBe(API_VERSION);
  });

  it('leaves the request id off a shared-cacheable response', async () => {
    const res = await finishApiResponse(json({ ok: true }, 200, { 'Cache-Control': 'public, max-age=60' }), trace, 'GET');
    expect(res.headers.get('X-Request-ID')).toBeNull();
    expect(res.headers.get('X-API-Version')).toBe(API_VERSION);
  });

  it('makes errors problems with the same id in instance and header', async () => {
    const res = await finishApiResponse(json({ error: 'nope' }, 403), trace, 'POST');
    expect(res.headers.get('X-Request-ID')).toBe(TRACE);
    expect((await res.json()).instance).toBe(`urn:cloudcdn:trace:${TRACE}`);
  });

  it('passes a WebSocket upgrade through untouched', async () => {
    const upgrade = { status: 101, headers: new Headers() };
    expect(await finishApiResponse(upgrade, trace, 'GET')).toBe(upgrade);
  });
});

describe('trace context', () => {
  it('parses a valid traceparent', () => {
    expect(parseTraceparent(`00-${TRACE}-00f067aa0ba902b7-01`)).toEqual({ traceId: TRACE, parentId: '00f067aa0ba902b7' });
  });

  it.each([
    [null], [''], ['garbage'], [`00-${'0'.repeat(32)}-00f067aa0ba902b7-01`], [`00-${TRACE}-${'0'.repeat(16)}-01`],
    [`ff-${TRACE}-00f067aa0ba902b7-01`], [`00-${TRACE.toUpperCase()}-00f067aa0ba902b7-01`],
  ])('refuses %s', (v) => expect(parseTraceparent(v)).toBeNull());

  it('continues an inbound trace with a new span', () => {
    const req = new Request('https://cloudcdn.pro/api/x', { headers: { traceparent: `00-${TRACE}-00f067aa0ba902b7-01` } });
    const t = createTrace(req);
    expect(t.traceId).toBe(TRACE);
    expect(t.parentSpanId).toBe('00f067aa0ba902b7');
    expect(t.spanId).not.toBe('00f067aa0ba902b7');
    expect(t.traceparent).toBe(`00-${TRACE}-${t.spanId}-01`);
  });

  it('starts a new trace without one', () => {
    const t = createTrace(new Request('https://cloudcdn.pro/api/x'));
    expect(t.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(t.parentSpanId).toBeNull();
  });
});

describe('the middleware applies the envelope to /api/* only', () => {
  const ctx = (path, next, headers = {}) => ({
    request: new Request(`https://cloudcdn.pro${path}`, { headers }),
    env: {},
    next: async () => next,
    data: {},
  });

  it('an unknown /api/* route gets a problem 404', async () => {
    const res = await onRequest(ctx('/api/nope', new Response(null, { status: 404 })));
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toBe('application/problem+json');
    const body = await res.json();
    expect(body.instance).toBe(`urn:cloudcdn:trace:${res.headers.get('X-Request-ID')}`);
  });

  it('keeps the caller trace id end to end', async () => {
    const res = await onRequest(ctx('/api/nope', json({ error: 'x' }, 400), { traceparent: `00-${TRACE}-00f067aa0ba902b7-01` }));
    expect(res.headers.get('X-Request-ID')).toBe(TRACE);
    expect(res.headers.get('X-Trace-Id')).toBe(TRACE);
    expect(res.headers.get('traceparent')).toMatch(new RegExp(`^00-${TRACE}-[0-9a-f]{16}-01$`));
  });

  it('hands handlers their own span in traceparent', async () => {
    let seen;
    const c = ctx('/api/ok', null, { traceparent: `00-${TRACE}-00f067aa0ba902b7-01` });
    c.next = async () => { seen = c.request.headers.get('traceparent'); return json({ ok: true }, 200); };
    const res = await onRequest(c);
    expect(seen).not.toContain('00f067aa0ba902b7');
    expect(seen).toBe(res.headers.get('traceparent'));
    expect(res.headers.get('X-API-Version')).toBe(API_VERSION);
  });

  it('leaves a non-API 404 page alone', async () => {
    const res = await onRequest(ctx('/favicon.ico', new Response('<h1>404</h1>', { status: 404, headers: { 'Content-Type': 'text/html' } })));
    expect(res.headers.get('Content-Type')).toBe('text/html');
    expect(res.headers.get('X-API-Version')).toBeNull();
  });
});

describe('problem type URIs resolve', () => {
  it('redirects a problem code to the Errors section', async () => {
    const res = route.onRequestGet({ params: { slug: 'invalid-parameter' } });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(route.ERRORS_DOC);
    expect(route.onRequestHead).toBe(route.onRequestGet);
  });

  it.each([[''], ['../etc'], ['A'.repeat(3)], [undefined]])('404s on %s', (slug) => {
    expect(route.onRequestGet({ params: { slug } }).status).toBe(404);
  });

  it('reserves the problems slug', () => {
    expect(isReservedSlug('problems')).toBe(true);
  });
});
