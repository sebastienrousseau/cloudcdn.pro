<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# 0003. Bounded Workers AI Budgets and Three-Layer Fallbacks

- **Status**: Accepted
- **Date**: 2026-06-21

## Context

Publicly reachable semantic search (`/api/search`) and RAG documentation chat (`/api/chat`) invoke Cloudflare Workers AI and Vectorize. Unbounded traffic spikes or upstream AI quota exhaustion could otherwise exhaust daily neuron allowances or surface `5xx` errors to end users.

## Decision

Guard Workers AI calls behind a three-layer resilience pipeline:

1. **Edge Cache API**: Day-bucketed responses (`1 h` TTL for search, `24 h` TTL for chat) absorb repeated queries at the PoP before touching Workers AI.
2. **Daily neuron budget and circuit breaker**: KV counters (`ai:neurons:YYYY-MM-DD` against `AI_DAILY_BUDGET`) and a short-lived circuit-breaker key (`ai:cb:open` for `AI_CB_TTL_SEC`) shed AI calls immediately when budgets or upstream errors trip.
3. **Deterministic degradation**: Search degrades from Vectorize embeddings to manifest substring/tag fuzzy matching (`mode: "fuzzy"`), and chat degrades to a curated 30-entry FAQ replayed over the identical SSE event contract (`metadata.source: "curated"`).

## Consequences

- **Positive**: AI quota exhaustion never surfaces as HTTP `5xx`, client SSE parsers need no special error-branching, and daily Workers AI spend stays predictably bounded.
- **Negative**: Curated chat and fuzzy search responses have lower recall than live LLM/vector inference while the circuit breaker is open, signaled explicitly via response metadata.
