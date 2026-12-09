// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Retention for the accounts database (D1). The Privacy Policy states
 * these periods; `scripts/tests/retention.test.js` keeps the two in step.
 *
 * Pages Functions have no cron trigger, so the purge runs from the
 * write paths that add rows (sign-in and sign-up), at most once per
 * PURGE_INTERVAL_SECONDS per isolate. A quiet service adds no rows, and
 * the next sign-in or sign-up removes whatever has aged out meanwhile.
 */

const DAY = 24 * 60 * 60;

export const RETENTION = Object.freeze({
  signupAttemptsDays: 30,
  auditEventsDays: 365,
});

export const PURGE_INTERVAL_SECONDS = 10 * 60;

let lastPurgeAt = 0;

/** Forget the per-isolate throttle (tests only). */
export function resetPurgeThrottle() {
  lastPurgeAt = 0;
}

/**
 * Delete rows past their retention period, in one batch:
 *   sessions            expired or signed out
 *   email_verifications expired
 *   signup_attempts     older than RETENTION.signupAttemptsDays
 *   audit_events        older than RETENTION.auditEventsDays
 */
export async function purgeExpired(db, now = Math.floor(Date.now() / 1000)) {
  const statements = [
    db.prepare(`DELETE FROM sessions WHERE expires_at < ?1 OR revoked_at IS NOT NULL`).bind(now),
    db.prepare(`DELETE FROM email_verifications WHERE expires_at < ?1`).bind(now),
    db.prepare(`DELETE FROM signup_attempts WHERE created_at < ?1`)
      .bind(now - RETENTION.signupAttemptsDays * DAY),
    db.prepare(`DELETE FROM audit_events WHERE created_at < ?1`)
      .bind(now - RETENTION.auditEventsDays * DAY),
  ];
  await db.batch(statements);
}

/**
 * Run purgeExpired unless this isolate ran it in the last
 * PURGE_INTERVAL_SECONDS. Never throws: retention must not break the
 * sign-in or sign-up that triggered it.
 */
export async function maybePurgeExpired(db, now = Math.floor(Date.now() / 1000)) {
  if (!db || now - lastPurgeAt < PURGE_INTERVAL_SECONDS) return false;
  lastPurgeAt = now;
  try {
    await purgeExpired(db, now);
    return true;
  } catch {
    return false;
  }
}
