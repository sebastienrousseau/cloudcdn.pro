// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Erase a user and the accounts they own from the accounts database.
 *
 * Every statement runs in one D1 batch (a single transaction), children
 * before parents, so the foreign keys hold at each step and a failure
 * leaves nothing half-deleted. Rows are deleted, not marked: the
 * `deleted_at` columns are for soft deletes this path does not use.
 *
 * Not reached from here: the operational audit log mirror in KV (day
 * buckets with a 90-day TTL) and Analytics Engine metrics (no IP, kept
 * up to three months); the Privacy Policy states both periods.
 */

const OWNED = `SELECT id FROM accounts WHERE owner_user_id = ?1`;

/**
 * How many other people belong to accounts this user owns. Erasing an
 * owner would delete those accounts from under them, so the caller
 * refuses while this is above zero.
 */
export async function otherMemberCount(db, userId) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM memberships
       WHERE account_id IN (${OWNED}) AND user_id <> ?1`
    )
    .bind(userId)
    .first();
  return Number(row.n);
}

/** The ids of the accounts this user owns. */
export async function ownedAccountIds(db, userId) {
  const { results } = await db.prepare(OWNED).bind(userId).all();
  return results.map((r) => r.id);
}

function eraseStatements(db, userId, email) {
  const byUser = (sql) => db.prepare(sql).bind(userId);
  const byEmail = (sql) => db.prepare(sql).bind(email);
  return [
    byUser(`DELETE FROM audit_events WHERE user_id = ?1 OR account_id IN (${OWNED})`),
    byUser(`DELETE FROM account_zones WHERE account_id IN (${OWNED})`),
    byUser(`UPDATE account_zones SET created_by_user_id = NULL WHERE created_by_user_id = ?1`),
    byUser(`DELETE FROM api_keys WHERE account_id IN (${OWNED})`),
    byUser(`UPDATE api_keys SET created_by_user_id = NULL WHERE created_by_user_id = ?1`),
    byUser(`DELETE FROM sessions WHERE user_id = ?1 OR account_id IN (${OWNED})`),
    byUser(`DELETE FROM memberships WHERE user_id = ?1 OR account_id IN (${OWNED})`),
    byUser(`DELETE FROM accounts WHERE owner_user_id = ?1`),
    byUser(`DELETE FROM consents WHERE user_id = ?1`),
    byUser(`DELETE FROM passkeys WHERE user_id = ?1`),
    byUser(`DELETE FROM oauth_identities WHERE user_id = ?1`),
    byUser(`DELETE FROM password_credentials WHERE user_id = ?1`),
    byEmail(`DELETE FROM signup_attempts WHERE lower(email) = lower(?1)`),
    byEmail(`DELETE FROM email_verifications WHERE lower(email) = lower(?1)`),
    byUser(`DELETE FROM users WHERE id = ?1`),
  ];
}

/** Delete the user, their accounts and every row linked to either. */
export async function eraseUser(db, { userId, email }) {
  await db.batch(eraseStatements(db, userId, email));
}
