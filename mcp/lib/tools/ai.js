// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * AI / search MCP tools — semantic search, RAG concierge, vision
 * endpoints, placeholder generators and the health check.
 *
 * Auth: search, chat, placeholders and the shallow health check are
 * public; the vision endpoints (alt text, smart crop, moderation) need the
 * read-only AccessKey; the deep health check needs the AccountKey.
 *
 * The vision and chat endpoints share a Workers AI budget guard; when the
 * daily quota trips, responses flip to cached / fuzzy / curated mode and
 * mark themselves with `degraded: true` so agents don't need to branch.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/ai
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { READ, op } from '../tool-kit.js';

const URL_PATH = z.string()
  .min(1)
  .max(2048)
  .describe('Relative asset path (e.g. "/clients/akande/v1/logos/logo.svg"). Absolute URLs are rejected.');

/**
 * Fold the /api/chat server-sent events (metadata, token..., done | error)
 * into one answer object.
 *
 * @param {string} text - Raw `text/event-stream` body.
 * @returns {{ ok: boolean, answer: object }}
 */
function parseChatStream(text) {
  const answer = { answer: '' };
  let ok = true;
  for (const block of text.split('\n\n')) {
    const event = /^event: (.+)$/m.exec(block)?.[1];
    const data = /^data: (.+)$/m.exec(block)?.[1];
    if (!event || !data) continue;
    const payload = JSON.parse(data);
    if (event === 'token') answer.answer += payload.text;
    else if (event === 'error') { ok = false; answer.error = payload.error; }
    else if (event === 'metadata') Object.assign(answer, pickMetadata(payload));
    else if (event === 'done') answer.followUps = payload.followUps;
  }
  return { ok, answer };
}

function pickMetadata({ sources, confidence, source, degraded }) {
  return { sources, confidence, source, degraded };
}

/**
 * Register the AI tools (`semantic_search`, `health_check`,
 * `generate_alt_text`, `smart_crop`, `moderate_image`, `placeholder_lqip`,
 * `placeholder_blurhash`, `chat_ask`) on the given MCP server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerAiTools(server) {
  registerSearchTools(server);
  registerVisionTools(server);
  registerPlaceholderTools(server);
}

function registerSearchTools(server) {
  server.tool(
    'semantic_search',
    'Search the asset catalog using natural language. Uses vector similarity (Cloudflare Vectorize) with fuzzy text fallback. Returns `mode: vector|fuzzy|cached` so agents can tell which layer responded; `degraded: true` indicates the AI path is bypassed (quota exhausted or unavailable).',
    {
      q: z.string().describe('Natural language search query (e.g., "dark blue banking background")'),
      limit: z.number().int().min(1).max(50).default(20).optional(),
    },
    ...op(READ, async ({ q, limit }) => api.get('/api/search', { params: { q, limit } }))
  );

  server.tool(
    'health_check',
    'Check the health status of the CloudCDN service. `deep: true` also probes the backend bindings (KV, D1, AI, Vectorize) and needs CLOUDCDN_ACCOUNT_KEY.',
    { deep: z.boolean().optional().describe('Run the deep binding probes (AccountKey required)') },
    ...op(READ, async ({ deep } = {}) => (
      deep ? api.get('/api/health', { auth: 'account', params: { deep: 1 } }) : api.get('/api/health')
    ))
  );

  server.tool(
    'chat_ask',
    'Ask the CloudCDN AI concierge a natural-language question about the platform — limits, how to use a specific endpoint, troubleshooting, etc. The concierge is a RAG agent over the `cdn/en/content/` knowledge base. Returns `{ answer, sources, confidence, source: "ai"|"cached"|"curated", degraded, followUps }`. When AI quota is exhausted the curated FAQ takes over (`source: "curated"`).',
    {
      question: z.string().min(1).max(1000).describe('Free-form question (max 1000 characters). Be specific — "how do I purge by tag" beats "purge help".'),
    },
    ...op(READ, async ({ question }) => {
      const res = await api.post('/api/chat', { message: question }, { responseType: 'text' });
      if (!res.ok) return res;
      const { ok, answer } = parseChatStream(res.data);
      return { ok, status: res.status, data: answer };
    })
  );
}

function registerVisionTools(server) {
  server.tool(
    'generate_alt_text',
    'Generate a short, accessibility-quality alt-text description for an image using a Workers AI vision model. Caches the result for 24 h. Returns `{ alt, model, source: "ai"|"cached", degraded, dateGenerated }`. Needs CLOUDCDN_ACCESS_KEY.',
    { url: URL_PATH },
    ...op(READ, async ({ url }) => api.get('/api/ai/alt-text', { auth: 'access', params: { url } }))
  );

  server.tool(
    'smart_crop',
    'Identify where the visual subject of an image sits and return a `gravity` value compatible with /api/transform. Output is one of nine compass directions plus "face" and "center", with a confidence band (`high|medium|low`). Needs CLOUDCDN_ACCESS_KEY.',
    { url: URL_PATH },
    ...op(READ, async ({ url }) => api.get('/api/ai/smart-crop', { auth: 'access', params: { url } }))
  );

  server.tool(
    'moderate_image',
    'Classify an image\'s safety across five categories (nudity, violence, drugs, hate symbols, gore) using a Workers AI vision model. Returns `{ safe, verdict: "safe"|"borderline"|"unsafe", categories, reasoning }`; unparseable model output is reported as "borderline". Needs CLOUDCDN_ACCESS_KEY.',
    { url: URL_PATH },
    ...op(READ, async ({ url }) => api.get('/api/ai/moderate', { auth: 'access', params: { url } }))
  );
}

function registerPlaceholderTools(server) {
  server.tool(
    'placeholder_lqip',
    'Generate a low-quality image placeholder (LQIP) as a base64 data URI. Returns `{ lqip: "data:image/webp;base64,...", bytes, width, dateGenerated }`. Deterministic per (url, size, blur) and cached for 24 h.',
    {
      url: URL_PATH,
      size: z.number().int().min(8).max(64).default(32).optional()
        .describe('Width of the downsampled placeholder in pixels. Clamped to [8, 64].'),
      blur: z.number().int().min(1).max(250).default(30).optional()
        .describe('Gaussian blur radius applied by Cloudflare Image Resizing.'),
    },
    ...op(READ, async ({ url, size, blur }) => api.get('/api/lqip', { params: { url, size, blur } }))
  );

  server.tool(
    'placeholder_blurhash',
    'Generate a content-addressable placeholder hash (40-char SHA-256 prefix) plus a base64 data URI for an image. Same downsampled WebP as the LQIP tool, keyed by content. Cached for 24 h per (url, size).',
    {
      url: URL_PATH,
      size: z.number().int().min(8).max(64).default(32).optional()
        .describe('Width of the downsampled placeholder in pixels.'),
    },
    ...op(READ, async ({ url, size }) => api.get('/api/blurhash', { params: { url, size } }))
  );
}
