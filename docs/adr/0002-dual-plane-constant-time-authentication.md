<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# 0002. Dual-Plane Constant-Time Authentication

- **Status**: Accepted
- **Date**: 2026-06-15

## Context

Storage upload pipelines (`PUT /api/storage/*`), CI cache invalidations (`POST /api/purge`), interactive browser sessions (`/dashboard`), and administrative zone/webhook/token mutations (`/api/core/*`, `/api/tokens`, `/api/webhooks`) carry distinct blast radii. Sharing one bearer credential across all planes would allow a compromised CI upload key to reconfigure zones or read audit logs.

## Decision

Split authentication into isolated planes (`AccessKey` for storage, `AccountKey` for control-plane operations, WebAuthn/FIDO2 passkeys + HMAC-signed `cdn_session` cookies for interactive sessions, and SHA-256 hashed D1 scoped bearer tokens for fine-grained automation). All secret comparisons use constant-time XOR routines (`timingSafeEqual` / `hmacVerify`), and any endpoint whose required secret binding is unset fails closed (`401` or `501`) rather than falling back to anonymous access.

## Consequences

- **Positive**: Compromised storage or purge tokens cannot escalate to control-plane mutations, timing side-channels are eliminated across cookie and signed-URL checks, and unconfigured bindings never fail open.
- **Negative**: Operators and MCP hosts configure separate `CLOUDCDN_ACCESS_KEY` and `CLOUDCDN_ACCOUNT_KEY` environment variables when exercising both planes.
