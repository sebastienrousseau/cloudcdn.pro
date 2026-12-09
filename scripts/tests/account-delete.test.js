// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * DELETE /api/account against the real schema (migrations applied to an
 * in-memory SQLite database): the signed-in user and the accounts they
 * own disappear with every linked row, and nobody else's data moves.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sqliteD1 } from './support/sqlite-d1.js';
import { sha256Hex } from '../../functions/api/auth/_lib.js';
import { onRequestDelete, onRequestOptions } from '../../functions/api/account/index.js';

const NOW = Math.floor(Date.now() / 1000);

// Rows tied to one person, keyed by table, so the tests can check that
// all of them go (for the deleted user) or all of them stay (for others).
async function seedPerson(db, { u, a, email, token }) {
  const run = (sql, ...args) => db.raw.prepare(sql).run(...args);
  run(`INSERT INTO users (id, email) VALUES (?, ?)`, u, email);
  run(`INSERT INTO password_credentials (user_id, hashed_password) VALUES (?, 'h')`, u);
  run(`INSERT INTO oauth_identities (id, user_id, provider, provider_user_id) VALUES (?, ?, 'github', ?)`, `o-${u}`, u, `gh-${u}`);
  run(`INSERT INTO passkeys (id, user_id, credential_id, public_key) VALUES (?, ?, ?, x'00')`, `pk-${u}`, u, Buffer.from(u));
  run(`INSERT INTO accounts (id, owner_user_id, name) VALUES (?, ?, ?)`, a, u, email);
  run(`INSERT INTO memberships (id, user_id, account_id, role) VALUES (?, ?, ?, 'owner')`, `m-${u}`, u, a);
  run(`INSERT INTO sessions (token_hash, user_id, account_id, expires_at) VALUES (?, ?, ?, ?)`,
    await sha256Hex(token), u, a, NOW + 3600);
  run(`INSERT INTO api_keys (id, account_id, name, prefix, hashed_secret, scopes, created_by_user_id)
       VALUES (?, ?, 'Default', 'cdn_test_x', 'h', '[]', ?)`, `k-${u}`, a, u);
  run(`INSERT INTO account_zones (id, account_id, name, slug, origin_url, edge_hostname, created_by_user_id)
       VALUES (?, ?, 'z', ?, 'https://o.example', ?, ?)`, `z-${u}`, a, `zone-${u}`, `${u}.example`, u);
  run(`INSERT INTO consents (id, user_id, type, policy_version) VALUES (?, ?, 'tos', '2026-12-08')`, `c-${u}`, u);
  run(`INSERT INTO audit_events (id, account_id, user_id, action, ip) VALUES (?, ?, ?, 'user.login', '203.0.113.9')`, `e-${u}`, a, u);
  run(`INSERT INTO signup_attempts (id, email, ip, outcome) VALUES (?, ?, '203.0.113.9', 'success')`, `s-${u}`, email.toUpperCase());
  run(`INSERT INTO email_verifications (id, email, code_hash, expires_at) VALUES (?, ?, 'h', ?)`, `v-${u}`, email, NOW + 600);
}

const PERSONAL = {
  users: 'id = ?', password_credentials: 'user_id = ?', oauth_identities: 'user_id = ?',
  passkeys: 'user_id = ?', accounts: 'owner_user_id = ?', memberships: 'user_id = ?',
  sessions: 'user_id = ?', consents: 'user_id = ?', audit_events: "id = 'e-' || ?",
};
const BY_ACCOUNT = { api_keys: 'account_id = ?', account_zones: 'account_id = ?' };
const BY_EMAIL = { signup_attempts: 'lower(email) = lower(?)', email_verifications: 'lower(email) = lower(?)' };

function rowsOf(db, { u, a, email }) {
  const out = {};
  for (const [t, w] of Object.entries(PERSONAL)) out[t] = db.count(t, w, u);
  for (const [t, w] of Object.entries(BY_ACCOUNT)) out[t] = db.count(t, w, a);
  for (const [t, w] of Object.entries(BY_EMAIL)) out[t] = db.count(t, w, email);
  return out;
}
const allOnes = (rows) => Object.fromEntries(Object.keys(rows).map((k) => [k, 1]));
const allZeros = (rows) => Object.fromEntries(Object.keys(rows).map((k) => [k, 0]));

const ADA = { u: 'u-ada', a: 'a-ada', email: 'Ada@Example.com', token: 'tok-ada' };
const BOB = { u: 'u-bob', a: 'a-bob', email: 'bob@example.com', token: 'tok-bob' };

function req({ token = ADA.token, body = { confirm: 'ada@example.com' }, raw } = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) headers.set('cookie', `__Host-cdn_session=${token}`);
  return new Request('https://cloudcdn.pro/api/account', {
    method: 'DELETE', headers, body: raw ?? JSON.stringify(body),
  });
}

let db;
let env;
beforeEach(async () => {
  db = sqliteD1();
  await seedPerson(db, ADA);
  await seedPerson(db, BOB);
  env = { ACCOUNTS_DB: db, RATE_KV: { delete: vi.fn(async () => {}) } };
});

describe('DELETE /api/account', () => {
  it('deletes the user, their account and every linked row', async () => {
    const res = await onRequestDelete({ request: req(), env });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    const rows = rowsOf(db, ADA);
    expect(rows).toEqual(allZeros(rows));
  });

  it('leaves other users untouched', async () => {
    await onRequestDelete({ request: req(), env });
    const rows = rowsOf(db, BOB);
    expect(rows).toEqual(allOnes(rows));
  });

  it('clears the session cookies and the cached usage figure', async () => {
    const res = await onRequestDelete({ request: req(), env });
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith('__Host-cdn_session=;') && c.includes('Max-Age=0'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('cdn_logged_in=;') && c.includes('Max-Age=0'))).toBe(true);
    expect(env.RATE_KV.delete).toHaveBeenCalledWith(expect.stringMatching(/^usage:a-ada:\d{4}-\d{2}$/));
  });

  it('still deletes when the usage cache cannot be cleared, or there is no KV', async () => {
    env.RATE_KV.delete = vi.fn(async () => { throw new Error('kv down'); });
    expect((await onRequestDelete({ request: req(), env })).status).toBe(200);
    expect(db.count('users', 'id = ?', ADA.u)).toBe(0);
    const noKv = await onRequestDelete({ request: req({ token: BOB.token, body: { confirm: BOB.email } }), env: { ACCOUNTS_DB: db } });
    expect(noKv.status).toBe(200);
    expect(db.count('users', 'id = ?', BOB.u)).toBe(0);
  });

  it('keeps API keys and zones Ada created in an account she does not own', async () => {
    db.raw.prepare(`INSERT INTO memberships (id, user_id, account_id, role) VALUES ('m-x', ?, ?, 'developer')`).run(ADA.u, BOB.a);
    db.raw.prepare(`UPDATE api_keys SET created_by_user_id = ? WHERE id = 'k-u-bob'`).run(ADA.u);
    const res = await onRequestDelete({ request: req(), env });
    expect(res.status).toBe(200);
    expect(db.count('api_keys', "id = 'k-u-bob' AND created_by_user_id IS NULL")).toBe(1);
    expect(db.count('memberships', 'account_id = ?', BOB.a)).toBe(1);
  });

  it('refuses with 409 while an owned account has other members, and deletes nothing', async () => {
    db.raw.prepare(`INSERT INTO memberships (id, user_id, account_id, role) VALUES ('m-y', ?, ?, 'viewer')`).run(BOB.u, ADA.a);
    const res = await onRequestDelete({ request: req(), env });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('account_has_members');
    const rows = rowsOf(db, ADA);
    expect(rows).toEqual(allOnes(rows));
  });

  it('requires the typed email to match, in any case', async () => {
    const wrong = await onRequestDelete({ request: req({ body: { confirm: 'bob@example.com' } }), env });
    expect(wrong.status).toBe(400);
    expect((await wrong.json()).error.code).toBe('confirmation_mismatch');
    const missing = await onRequestDelete({ request: req({ body: {} }), env });
    expect(missing.status).toBe(400);
    expect(db.count('users', 'id = ?', ADA.u)).toBe(1);
    const upper = await onRequestDelete({ request: req({ body: { confirm: ' ADA@EXAMPLE.COM ' } }), env });
    expect(upper.status).toBe(200);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await onRequestDelete({ request: req({ raw: 'nope' }), env });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('answers 401 without a session and 503 without the database', async () => {
    expect((await onRequestDelete({ request: req({ token: null }), env })).status).toBe(401);
    expect((await onRequestDelete({ request: req(), env: {} })).status).toBe(503);
  });

  it('removes nothing when the batch fails part-way', async () => {
    const realBatch = db.batch;
    db.batch = (statements) => realBatch([...statements.slice(0, 5), db.prepare('DELETE FROM no_such_table')]);
    const res = await onRequestDelete({ request: req(), env });
    expect(res.status).toBe(500);
    const rows = rowsOf(db, ADA);
    expect(rows).toEqual(allOnes(rows));
  });

  it('answers the CORS preflight with the methods it serves', async () => {
    const res = await onRequestOptions();
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toBe('DELETE, OPTIONS');
  });
});
