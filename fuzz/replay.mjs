#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Deterministic security parser corpus replay + seeded mutation harness.
 *
 * Replays committed fixed-bug regression payloads under `fuzz/corpus/` and
 * runs bounded pseudo-random mutations against `sanitizeSvg`, `parseCookies`,
 * and `hmacVerify` on every CI push.
 */

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hmacSign, hmacVerify, parseCookies } from '../functions/api/_shared.js';
import { sanitizeSvg } from '../functions/api/pipeline.js';

const FORBIDDEN_TAG_RE = /<\s*(script|iframe|foreignobject|object|embed|link)\b/i;
const FORBIDDEN_HANDLER_RE = /<[a-zA-Z][^>]*\son[a-z]+\s*=/i;

function readCorpus(name) {
  const path = new URL(`./corpus/${name}`, import.meta.url);
  return JSON.parse(readFileSync(path, 'utf8'));
}

function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertSvgSafe(output, label) {
  if (FORBIDDEN_TAG_RE.test(output)) {
    throw new Error(`Forbidden tag survived sanitizeSvg in ${label}: ${output}`);
  }
  if (FORBIDDEN_HANDLER_RE.test(output)) {
    throw new Error(`Event handler survived sanitizeSvg in ${label}: ${output}`);
  }
}

function verifySvgCase(entry) {
  const cleaned = sanitizeSvg(entry.input);
  assertSvgSafe(cleaned, entry.id);
  const lower = cleaned.toLowerCase();
  for (const token of entry.mustNotContain || []) {
    if (lower.includes(token.toLowerCase())) {
      throw new Error(`Regression token "${token}" survived in ${entry.id}`);
    }
  }
  for (const token of entry.mustKeep || []) {
    if (!cleaned.includes(token)) {
      throw new Error(`Expected safe token "${token}" missing in ${entry.id}`);
    }
  }
  if (sanitizeSvg(cleaned) !== cleaned) {
    throw new Error(`sanitizeSvg was not idempotent for ${entry.id}`);
  }
}

const SVG_FRAGMENTS = [
  '<svg ', '</svg>', '<script>', '</script >', 'href=javascript:1 ',
  'onload=x() ', 'xlink:href="vbscript:1" ', '<foreignObject>', 'data:text/html,1',
  '<rect width="9" />', '"', "'", '=', '>', '<', ' ',
];

function runSvgMutations(rounds, rand) {
  for (let i = 0; i < rounds; i++) {
    const count = 2 + Math.floor(rand() * 8);
    let sample = '';
    for (let j = 0; j < count; j++) {
      const idx = Math.floor(rand() * SVG_FRAGMENTS.length);
      sample += SVG_FRAGMENTS[idx];
    }
    const cleaned = sanitizeSvg(sample);
    assertSvgSafe(cleaned, `mutation-${i}`);
  }
}

function verifyCookies(headers, rounds, rand) {
  for (const header of headers) {
    const parsed = parseCookies(header);
    for (const key of Object.keys(parsed)) {
      if (!key || key !== key.trim()) {
        throw new Error(`Invalid cookie key "${key}" parsed from "${header}"`);
      }
    }
  }
  for (let i = 0; i < rounds; i++) {
    const raw = `k${i}=${Math.floor(rand() * 1e6)}; ; =bad; flag=${i}`;
    parseCookies(raw);
  }
}

async function verifyHmac(items) {
  for (const item of items) {
    const sig = await hmacSign(item.secret, item.data);
    if (!(await hmacVerify(item.secret, item.data, sig))) {
      throw new Error('Authentic HMAC failed verification');
    }
    const flipped = (sig[0] === 'a' ? 'b' : 'a') + sig.slice(1);
    if (await hmacVerify(item.secret, item.data, flipped)) {
      throw new Error('Forged HMAC passed verification');
    }
    if (await hmacVerify(item.secret, item.data, sig.slice(0, -2))) {
      throw new Error('Truncated HMAC passed verification');
    }
  }
}

/**
 * Replay the committed regression corpus and deterministic fuzz mutations.
 *
 * @param {{ rounds?: number, seed?: number }} [options]
 * @returns {Promise<{ svgCases: number, cookieCases: number, hmacCases: number, mutations: number }>}
 */
export async function runFuzzReplay(options = {}) {
  const rounds = options.rounds ?? 150;
  const rand = createPrng(options.seed ?? 0x20260401);
  const svgCorpus = readCorpus('svg-sanitizer.json');
  const httpCorpus = readCorpus('cookies-and-hmac.json');

  for (const entry of svgCorpus.cases) {
    verifySvgCase(entry);
  }
  runSvgMutations(rounds, rand);
  verifyCookies(httpCorpus.cookies, rounds, rand);
  await verifyHmac(httpCorpus.hmac);

  return {
    svgCases: svgCorpus.cases.length,
    cookieCases: httpCorpus.cookies.length,
    hmacCases: httpCorpus.hmac.length,
    mutations: rounds * 2,
  };
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  const summary = await runFuzzReplay();
  process.stdout.write(
    `fuzz replay passed: ${summary.svgCases} svg + ${summary.cookieCases} cookie + ${summary.hmacCases} hmac seeds, ${summary.mutations} mutations\n`,
  );
}
