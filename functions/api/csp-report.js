// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * POST /api/csp-report: Content-Security-Policy violation reports, from
 * the Reporting API (`report-to csp-endpoint`, application/reports+json)
 * or the legacy `report-uri` shape (application/csp-report).
 *
 * Each violation becomes one Analytics Engine point holding only the
 * directive and the blocked origin: no page URL, path, query or address
 * is kept, since those can carry tokens or personal data. Browsers send
 * these without credentials; the endpoint is public and rate-limited.
 */

import { checkRateLimit, recordMetric } from "./_shared.js";

const MAX_BYTES = 16 * 1024;
const MAX_REPORTS = 20;
const TYPES = ["application/reports+json", "application/csp-report", "application/json"];
const KEYWORD = /^[a-z][a-z-]{0,19}$/;

const empty = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** "https://evil.example/x.js?t=1" -> "https://evil.example"; keywords such as "inline" pass through. */
export function blockedOrigin(value) {
  const v = String(value ?? "");
  if (KEYWORD.test(v)) return v;
  try {
    const { protocol, origin } = new URL(v);
    return /^https?:$/.test(protocol) ? origin : protocol.replace(/:$/, "");
  } catch {
    return "other";
  }
}

function directiveOf(r) {
  const d = String(r.effectiveDirective ?? r["effective-directive"] ?? r["violated-directive"] ?? "").split(" ")[0];
  return KEYWORD.test(d) ? d : "unknown";
}

// Both shapes, flattened to the per-violation bodies.
export function violations(payload) {
  if (Array.isArray(payload)) {
    return payload.filter((r) => r?.type === "csp-violation" && r.body).map((r) => r.body);
  }
  return payload?.["csp-report"] ? [payload["csp-report"]] : [];
}

async function readPayload(request) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return { status: 413 };
  try { return { payload: JSON.parse(text) }; } catch { return { status: 400 }; }
}

export async function onRequestPost({ request, env }) {
  const type = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES.includes(type)) return empty(415);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rl = await checkRateLimit(env, `rl:csp-report:${ip}`, 60, 60);
  if (!rl.allowed) return empty(429);
  const { payload, status } = await readPayload(request);
  if (status) return empty(status);
  for (const v of violations(payload).slice(0, MAX_REPORTS)) {
    recordMetric(env, { kind: "csp", endpoint: "csp-report", status: 204, source: `${directiveOf(v)} ${blockedOrigin(v.blockedURL ?? v["blocked-uri"])}` });
  }
  return empty(204);
}
