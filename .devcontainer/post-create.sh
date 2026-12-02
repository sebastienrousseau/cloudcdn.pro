#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Boot the devcontainer to a working `make check` using only lockfile-pinned
# installs (no unpinned @latest fetches, preserving OpenSSF Scorecard
# Pinned-Dependencies compliance).
set -euo pipefail

echo "==> Node.js toolchain"
node --version
npm --version

echo "==> Installing deterministic root and MCP dependencies"
npm ci --ignore-scripts
npm --prefix mcp ci --ignore-scripts

echo "==> Running unit and integration suites"
make test

echo "Ready. Run 'make check' for the full validation gate or 'make help' to list targets."
