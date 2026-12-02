// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { renderRecipes, syncPkgRecipes } from '../generate-pkg.mjs';

describe('generate-pkg', () => {
  it('keeps committed pkg/ recipes synchronized with mcp/package.json', () => {
    const result = syncPkgRecipes(undefined, true);
    expect(result.stale).toEqual([]);
  });

  it('renders Homebrew, AUR, and Nix recipes containing the package version', () => {
    const recipes = renderRecipes({ version: '9.9.9', homepage: 'https://cloudcdn.pro' });
    expect(recipes['pkg/brew/cloudcdn-mcp.rb']).toContain('version "9.9.9"');
    expect(recipes['pkg/aur/PKGBUILD']).toContain('pkgver=9.9.9');
    expect(recipes['pkg/nix/package.nix']).toContain('version = "9.9.9";');
  });
});
