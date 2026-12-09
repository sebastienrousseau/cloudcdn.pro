// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * An in-memory accounts database for tests: Node's built-in SQLite with
 * the repository's migrations applied, behind the part of the D1
 * binding the Functions use (prepare/bind/first/all/run and batch).
 * Foreign keys are on, as in D1, so a delete in the wrong order fails
 * here as it would in production.
 */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = path.join(process.cwd(), 'migrations');

function statement(db, sql, args = []) {
  return {
    bind: (...next) => statement(db, sql, next),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { success: true, meta: { changes: r.changes } };
    },
    exec: () => db.prepare(sql).run(...args),
  };
}

export function sqliteD1() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(path.join(MIGRATIONS, file), 'utf8'));
  }
  db.exec('PRAGMA foreign_keys = ON');
  return {
    raw: db,
    prepare: (sql) => statement(db, sql),
    batch: async (statements) => {
      db.exec('BEGIN');
      try {
        const results = statements.map((s) => s.exec());
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    count: (table, where = '1=1', ...args) =>
      Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...args).n),
  };
}
