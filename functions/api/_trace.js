// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Lightweight request tracing compatible with W3C Trace Context.
 * Generates trace/span IDs and measures duration for structured logging.
 */
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;

/** `{ traceId, parentId }` from a W3C traceparent (version 00), or null. */
export function parseTraceparent(value) {
  const m = TRACEPARENT.exec(value || '');
  if (!m || /^0+$/.test(m[1]) || /^0+$/.test(m[2])) return null;
  return { traceId: m[1], parentId: m[2] };
}

export function createTrace(request) {
  // Continue a caller's trace when it sends a valid traceparent.
  const parent = parseTraceparent(request?.headers?.get?.('traceparent'));
  const traceId = parent?.traceId ?? crypto.randomUUID().replace(/-/g, '');
  const spanId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const startTime = Date.now();

  return {
    traceId,
    spanId,
    parentSpanId: parent?.parentId ?? null,
    startTime,
    /** Create a child span for sub-operations (AI, Vectorize, GitHub API) */
    child(name) {
      const childSpanId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      const childStart = Date.now();
      return {
        name,
        spanId: childSpanId,
        parentSpanId: spanId,
        traceId,
        end() {
          return { name, spanId: childSpanId, parentSpanId: spanId, traceId, durationMs: Date.now() - childStart };
        },
      };
    },
    /** Finalize the root span with duration */
    end(status = 200) {
      return {
        traceId,
        spanId,
        durationMs: Date.now() - startTime,
        status,
        url: request?.url,
        method: request?.method,
      };
    },
    /** W3C traceparent header value */
    get traceparent() {
      return `00-${traceId}-${spanId}-01`;
    },
  };
}
