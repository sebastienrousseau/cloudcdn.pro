// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveSecret, secretsDir } from '../lib/secrets.js';

afterEach(() => {
  delete process.env.CLOUDCDN_MCP_SECRETS_DIR;
});

describe('secretsDir', () => {
  it('prefers CLOUDCDN_MCP_SECRETS_DIR, then XDG_CONFIG_HOME, then ~/.config', () => {
    expect(secretsDir({ CLOUDCDN_MCP_SECRETS_DIR: '/s', XDG_CONFIG_HOME: '/x' })).toBe('/s');
    expect(secretsDir({ XDG_CONFIG_HOME: '/x' })).toBe(join('/x', 'cloudcdn-mcp', 'secrets'));
    expect(secretsDir({})).toBe(join(homedir(), '.config', 'cloudcdn-mcp', 'secrets'));
  });

  it('reads process.env by default', () => {
    process.env.CLOUDCDN_MCP_SECRETS_DIR = '/from-env';
    expect(secretsDir()).toBe('/from-env');
  });
});

describe('saveSecret', () => {
  it('neutralises path characters in the id', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cloudcdn-mcp-test-'));
    process.env.CLOUDCDN_MCP_SECRETS_DIR = dir;
    try {
      const file = await saveSecret('token', '../../etc/passwd', 'x');
      expect(file).toBe(join(dir, 'token-______etc_passwd.txt'));
      expect(readdirSync(dir)).toEqual(['token-______etc_passwd.txt']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
