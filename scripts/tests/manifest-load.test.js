// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getManifest, clearManifestCache } from '../../functions/api/_shared.js';

beforeEach(() => clearManifestCache());

describe('getManifest', () => {
  it('throws a clear error on a non-OK fetch and caches nothing', async () => {
    const env = { ASSETS: { fetch: vi.fn()
      .mockResolvedValueOnce(new Response('<html>oops</html>', { status: 503 }))
      .mockResolvedValueOnce(new Response('[{"path":"a/b.svg"}]')) } };
    await expect(getManifest(env, 'https://cloudcdn.pro/api/assets')).rejects.toThrow('manifest.json returned 503');
    expect(await getManifest(env, 'https://cloudcdn.pro/api/assets')).toEqual([{ path: 'a/b.svg' }]);
  });
});
