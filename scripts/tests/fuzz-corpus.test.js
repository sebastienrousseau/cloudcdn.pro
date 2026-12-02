// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { runFuzzReplay } from '../../fuzz/replay.mjs';

describe('security parser corpus and deterministic fuzz replay', () => {
  it('replays all regression seeds and mutation rounds cleanly', async () => {
    const result = await runFuzzReplay({ rounds: 100, seed: 42 });
    expect(result.svgCases).toBeGreaterThanOrEqual(7);
    expect(result.cookieCases).toBeGreaterThanOrEqual(6);
    expect(result.hmacCases).toBeGreaterThanOrEqual(2);
    expect(result.mutations).toBe(200);
  });
});
