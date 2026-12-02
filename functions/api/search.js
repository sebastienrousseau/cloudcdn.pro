// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Semantic asset search — vector + fuzzy hybrid.
 *
 * GET /api/search?q=dark+blue+banking+background&limit=20
 *
 * Optimizations:
 *   - Cached manifest (shared isolate cache)
 *   - Pre-built search index (lowercase haystack per entry, built once)
 *   - Single-pass scored selection (no intermediate arrays)
 *   - No new URL() — pathname extracted from raw string
 */

import {
  getManifest, checkRateLimit, errorResponse, rateLimitHeaders,
  AI_COST, aiBudgetState, aiBudgetCharge, aiBudgetTrip, isAiQuotaError,
  normalizeQuery, hashString, buildCacheKey, cacheGet, cacheSet,
  headFromGet,
} from './_shared.js';
import { matchedBotUa, isAllowedReferer } from './transform.js';

const SEARCH_CACHE_TTL_SEC = 3600;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=60',
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const VECTOR_SCORE_THRESHOLD = 0.5;

// ── Pre-built search index (isolate-scoped) ──
let _indexCache = null;
let _indexManifest = null;

function getSearchIndex(manifest) {
  // Rebuild only when manifest reference changes
  if (_indexManifest === manifest && _indexCache) return _indexCache;

  _indexCache = manifest.map(entry => ({
    entry,
    // Pre-compute lowercase haystack once — not per query
    haystack: (entry.name + ' ' + entry.path + ' ' + entry.project + ' ' + entry.category + ' ' + entry.format).toLowerCase(),
  }));
  _indexManifest = manifest;
  return _indexCache;
}

function tokenize(str) {
  return str.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
}

function countTokenMatches(haystack, tokens) {
  let matched = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) matched++;
  }
  return matched;
}

function findMinSlot(results) {
  let minIdx = 0;
  for (let r = 1; r < results.length; r++) {
    if (results[r].score < results[minIdx].score) minIdx = r;
  }
  return minIdx;
}

function upsertTopResult(results, candidate, limit, currentMinIdx) {
  if (results.length < limit) {
    results.push(candidate);
    return results.length === limit ? findMinSlot(results) : currentMinIdx;
  }
  if (candidate.score > results[currentMinIdx].score) {
    results[currentMinIdx] = candidate;
    return findMinSlot(results);
  }
  return currentMinIdx;
}

/**
 * Single-pass scored selection — O(n) with no intermediate arrays.
 * Uses a min-heap-like approach: maintain top-K scored items.
 */
function fuzzySearch(index, query, limit) {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const invLen = 1 / tokens.length;

  const results = [];
  let minIdx = 0;

  for (const item of index) {
    const matched = countTokenMatches(item.haystack, tokens);
    if (matched === 0) continue;
    const score = Math.round(matched * invLen * 1000) / 1000;
    minIdx = upsertTopResult(results, { ...item.entry, score }, limit, minIdx);
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}

function pickStr(val, fallback = '') {
  return val || fallback;
}

function mapVectorMatch(m) {
  const meta = m.metadata || {};
  return {
    name: pickStr(meta.name, m.id),
    path: pickStr(meta.path),
    project: pickStr(meta.project),
    category: pickStr(meta.category),
    format: pickStr(meta.format),
    size: meta.size || 0,
    score: Math.round(m.score * 1000) / 1000,
  };
}

async function runVectorLookup(env, query, limit) {
  const { AI, VECTOR_INDEX } = env;
  if (!AI || !VECTOR_INDEX) {
    return { results: [], degraded: false, cacheable: false };
  }

  const budget = await aiBudgetState(env);
  if (budget.exhausted) {
    return { results: [], degraded: true, cacheable: false };
  }

  try {
    const { data: queryVector } = await AI.run('@cf/baai/bge-base-en-v1.5', { text: [query] });
    // Charge after success only — failed calls don't bill on Workers AI.
    await aiBudgetCharge(env, AI_COST.embed_bge_base);
    const matches = await VECTOR_INDEX.query(queryVector[0], {
      topK: limit,
      namespace: 'assets',
      returnMetadata: 'all',
    });
    const results = [];
    for (const m of matches.matches) {
      if (m.score > VECTOR_SCORE_THRESHOLD) results.push(mapVectorMatch(m));
    }
    return { results, degraded: false, cacheable: true };
  } catch (err) {
    // Trip breaker on quota-shaped errors so the next ~60s of requests
    // skip the AI call entirely instead of repeatedly failing.
    if (isAiQuotaError(err)) await aiBudgetTrip(env, 'search_vector_quota');
    return { results: [], degraded: false, cacheable: false };
  }
}

function parseSearchParams(rawUrl) {
  const qmark = rawUrl.indexOf('?');
  const params = new URLSearchParams(qmark === -1 ? '' : rawUrl.slice(qmark + 1));
  const query = params.get('q')?.trim();
  const limit = Math.min(Math.max(parseInt(params.get('limit')) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  return { query, limit };
}

function readHeader(request, name) {
  const headers = request.headers;
  return (headers && headers.get && headers.get(name)) || '';
}

async function enforceRequestGuards(request, env) {
  // Bot blocklist + Referer guard (PR #108 hardening cohort).
  // /api/search is Workers AI + Vectorize-backed — bot abuse costs
  // real AI budget per request.
  const botMatch = matchedBotUa(readHeader(request, 'user-agent'));
  if (botMatch) {
    return { blocked: errorResponse(403, 'bot_blocked', `User-Agent "${botMatch}" is blocked from this endpoint.`) };
  }
  if (!isAllowedReferer(readHeader(request, 'referer'))) {
    return { blocked: errorResponse(403, 'hotlink_blocked', 'Off-domain hotlinking of /api/search is not allowed.') };
  }

  // Rate limit: 100 req/minute per IP
  const ip = readHeader(request, 'cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(env, `rl:search:${ip}`, 100, 60);
  if (!rl.allowed) {
    return {
      blocked: errorResponse(
        429,
        'TooManyRequests',
        'Rate limit exceeded for search endpoint. Maximum 100 requests per minute per IP address. Wait before retrying.',
        { retryAfter: '60', limit: rl.limit },
      ),
    };
  }
  return { rl };
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const guard = await enforceRequestGuards(request, env);
  if (guard.blocked) return guard.blocked;

  const rawUrl = request.url;
  const { query, limit } = parseSearchParams(rawUrl);
  if (!query) {
    return new Response(JSON.stringify({ error: 'Query parameter "q" is required' }), { status: 400, headers: CORS_HEADERS });
  }

  try {
    // 0. Response cache lookup — cheap, no AI cost, no Vectorize cost.
    const cacheHash = await hashString(`${normalizeQuery(query)}|${limit}`);
    const cacheKey = buildCacheKey('search', cacheHash);
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return new Response(
        JSON.stringify({ ...cached, mode: 'cached' }),
        { headers: { ...CORS_HEADERS, ...rateLimitHeaders(guard.rl) } },
      );
    }

    // 1. Vector search — only attempt when AI budget allows.
    const vectorOut = await runVectorLookup(env, query, limit);
    let results = vectorOut.results;
    const mode = results.length > 0 ? 'vector' : 'fuzzy';

    // 2. Fuzzy fallback — also serves when AI is disabled, exhausted, or low-confidence.
    if (results.length === 0) {
      const manifest = await getManifest(env, rawUrl);
      results = fuzzySearch(getSearchIndex(manifest), query, limit);
    }

    const body = { results, query, count: results.length, mode, degraded: vectorOut.degraded };

    // Cache non-degraded vector and post-vector fuzzy results so repeat queries
    // do not re-run Workers AI embeddings when zero vectors exceed threshold.
    if (vectorOut.cacheable && results.length > 0) {
      await cacheSet(cacheKey, body, SEARCH_CACHE_TTL_SEC);
    }

    return new Response(JSON.stringify(body), { headers: { ...CORS_HEADERS, ...rateLimitHeaders(guard.rl) } });
  } catch {
    return new Response(JSON.stringify({ error: 'Search failed. Please try again.' }), { status: 500, headers: CORS_HEADERS });
  }
}

export const onRequestHead = headFromGet(onRequestGet);

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Max-Age': '86400' },
  });
}
