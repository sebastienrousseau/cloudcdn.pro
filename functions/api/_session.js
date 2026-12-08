// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Admin session cookies are `<expires>.<nonce>.<hmac>`: a 10-digit
// unix-seconds expiry, 32 lowercase hex nonce characters and a 64-char
// lowercase hex HMAC-SHA256. Anything else is refused before the MAC is
// checked, so a value signed for another purpose (a passkey challenge,
// for instance) can never pass as a session because its MAC verifies.
const ADMIN_SESSION = /^(\d{10})\.([0-9a-f]{32})\.([0-9a-f]{64})$/;

/**
 * Parse an admin session cookie value.
 *
 * @param {unknown} value
 * @param {number} [nowSeconds]
 * @returns {{ token: string, sig: string } | null}  null if malformed or expired
 */
export function parseAdminSession(value, nowSeconds = Date.now() / 1000) {
  const m = typeof value === 'string' ? ADMIN_SESSION.exec(value) : null;
  if (!m || Number(m[1]) <= nowSeconds) return null;
  return { token: `${m[1]}.${m[2]}`, sig: m[3] };
}
