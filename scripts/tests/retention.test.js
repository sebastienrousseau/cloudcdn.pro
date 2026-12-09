// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Retention purge against the real schema, its hooks on sign-in and
 * sign-up, and the periods the Privacy Policy states.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { sqliteD1 } from './support/sqlite-d1.js';
import {
  purgeExpired, maybePurgeExpired, resetPurgeThrottle, RETENTION, PURGE_INTERVAL_SECONDS,
} from '../../functions/api/auth/_retention.js';
import { mintSession, recordSignupAttempt } from '../../functions/api/auth/_lib.js';

const NOW = Math.floor(Date.now() / 1000);
const DAY = 86400;

function seed(db) {
  const run = (sql, ...args) => db.raw.prepare(sql).run(...args);
  run(`INSERT INTO users (id, email) VALUES ('u1', 'a@example.com')`);
  run(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('live', 'u1', ?)`, NOW + 60);
  run(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('expired', 'u1', ?)`, NOW - 1);
  run(`INSERT INTO sessions (token_hash, user_id, expires_at, revoked_at) VALUES ('signed-out', 'u1', ?, ?)`, NOW + 60, NOW - 5);
  run(`INSERT INTO email_verifications (id, email, code_hash, expires_at) VALUES ('v-live', 'a@example.com', 'h', ?)`, NOW + 60);
  run(`INSERT INTO email_verifications (id, email, code_hash, expires_at) VALUES ('v-old', 'a@example.com', 'h', ?)`, NOW - 1);
  const signupCut = NOW - RETENTION.signupAttemptsDays * DAY;
  run(`INSERT INTO signup_attempts (id, outcome, created_at) VALUES ('s-keep', 'success', ?)`, signupCut);
  run(`INSERT INTO signup_attempts (id, outcome, created_at) VALUES ('s-drop', 'success', ?)`, signupCut - 1);
  const auditCut = NOW - RETENTION.auditEventsDays * DAY;
  run(`INSERT INTO audit_events (id, action, created_at) VALUES ('e-keep', 'x', ?)`, auditCut);
  run(`INSERT INTO audit_events (id, action, created_at) VALUES ('e-drop', 'x', ?)`, auditCut - 1);
}

const ids = (db, table, col = 'id') =>
  db.raw.prepare(`SELECT ${col} AS id FROM ${table} ORDER BY 1`).all().map((r) => r.id);

let db;
beforeEach(() => {
  db = sqliteD1();
  seed(db);
  resetPurgeThrottle();
});

describe('purgeExpired', () => {
  it('deletes exactly the rows past their period', async () => {
    await purgeExpired(db, NOW);
    expect(ids(db, 'sessions', 'token_hash')).toEqual(['live']);
    expect(ids(db, 'email_verifications')).toEqual(['v-live']);
    expect(ids(db, 'signup_attempts')).toEqual(['s-keep']);
    expect(ids(db, 'audit_events')).toEqual(['e-keep']);
  });
});

describe('maybePurgeExpired', () => {
  it('runs at most once per interval in an isolate', async () => {
    expect(await maybePurgeExpired(db, NOW)).toBe(true);
    expect(await maybePurgeExpired(db, NOW + PURGE_INTERVAL_SECONDS - 1)).toBe(false);
    expect(await maybePurgeExpired(db, NOW + PURGE_INTERVAL_SECONDS)).toBe(true);
  });

  it('never throws, and skips without a database', async () => {
    const broken = { prepare: () => { throw new Error('d1 down'); } };
    await expect(maybePurgeExpired(broken, NOW)).resolves.toBe(false);
    resetPurgeThrottle();
    await expect(maybePurgeExpired(null, NOW)).resolves.toBe(false);
  });
});

describe('purge hooks', () => {
  it('signing in purges expired rows', async () => {
    await mintSession({ ACCOUNTS_DB: db }, { userId: 'u1' });
    expect(ids(db, 'sessions', 'token_hash')).not.toContain('expired');
    expect(ids(db, 'sessions', 'token_hash')).toHaveLength(2);
  });

  it('a sign-up attempt purges expired rows', async () => {
    await recordSignupAttempt({ ACCOUNTS_DB: db }, { email: 'b@example.com', outcome: 'invalid' });
    expect(ids(db, 'email_verifications')).toEqual(['v-live']);
  });
});

describe('Privacy Policy', () => {
  const policy = readFileSync('cdn/en/content/privacy.html', 'utf8');

  it('states the periods the purge enforces', () => {
    expect(policy).toContain(`<strong>Sign-up attempts:</strong> ${RETENTION.signupAttemptsDays} days.`);
    expect(RETENTION.auditEventsDays).toBe(365);
    expect(policy).toContain('<strong>Account audit events:</strong> 1 year');
  });

  it('points to self-serve deletion and the privacy address', () => {
    expect(policy).toContain('href="/content/account"');
    expect(policy).toContain('privacy@cloudcdn.pro');
    expect(policy).not.toContain('not yet available');
  });
});
