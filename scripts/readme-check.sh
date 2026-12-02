#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Fail unless README.md follows the portfolio README template
# (~/Code/README-TEMPLATE.md, AGENTS.md §7.3): an SPDX comment on line 1,
# a centred plain-text h1, the template's 17 second-level headings in exact
# order, no unresolved {{UPPER_SNAKE_CASE}} variable outside code, the
# template's six-badge row (all for-the-badge, with the toolchain badge
# matching package.json's Node.js floor), a committed .github/demo.gif under
# the badge row, and valid relative file targets.

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
readme="${1:-README.md}"
[ -f "${readme}" ] || { echo "readme-check: ${readme} not found" >&2; exit 1; }

spdx=$(sed -n '1s|^<!-- SPDX-License-Identifier: \(.*\) -->$|\1|p' "${readme}")
[ -n "${spdx}" ] || { echo "readme-check: line 1 is not <!-- SPDX-License-Identifier: ... -->" >&2; exit 1; }

project=$(sed -n 's|^<h1 align="center">\([^<]*\)</h1>$|\1|p' "${readme}" | head -1)
[ -n "${project}" ] || { echo "readme-check: no centred plain-text <h1 align=\"center\">name</h1>" >&2; exit 1; }

expected=$(cat <<LIST
Contents
Install
Requirements
Quick Start
The ${project} ecosystem
Capabilities at a glance
Ecosystem comparison
Benchmarks
Features
Configuration
Examples
When not to use ${project}
Development
Security
Documentation
Stability guarantees
License
LIST
)

outside_code=$(awk '/^[[:space:]]*(```|~~~)/ { fence = !fence; next } !fence' "${readme}")
actual=$(sed -n 's/^## //p' <<<"${outside_code}")
if [ "${actual}" != "${expected}" ]; then
  echo "readme-check: second-level headings differ from the template:" >&2
  diff <(echo "${expected}") <(echo "${actual}") >&2 || true
  exit 1
fi

# shellcheck disable=SC2001,SC2016
tokens=$(sed 's/`[^`]*`//g' <<<"${outside_code}" | grep -oE '\{\{ *[A-Z][A-Z0-9_]* *\}\}' || true)
[ -z "${tokens}" ] || { echo "readme-check: unresolved template variables: ${tokens}" >&2; exit 1; }

badges=$(grep -o '<img src="https://img.shields.io/[^"]*" alt="[^"]*"' "${readme}" || true)
alts=$(grep -o 'alt="[^"]*"' <<<"${badges}" | cut -d'"' -f2 || true)
floor=$(node -p "(JSON.parse(require('node:fs').readFileSync('package.json','utf8')).engines?.node || '').replace(/^[^0-9]*/, '').split('.')[0]")
[ -n "${floor}" ] || { echo "readme-check: no engines.node floor in package.json" >&2; exit 1; }

expected_alts=$(cat <<LIST
Build
Registry
Docs
OpenSSF Scorecard
License: ${spdx}
Node.js ${floor}+
LIST
)
if [ "${alts}" != "${expected_alts}" ]; then
  echo "readme-check: the badge row differs from the template's six badges:" >&2
  diff <(echo "${expected_alts}") <(echo "${alts}") >&2 || true
  exit 1
fi
if grep -v 'style=for-the-badge' <<<"${badges}" >&2; then
  echo "readme-check: every badge must be style=for-the-badge" >&2
  exit 1
fi
grep -q "img.shields.io/badge/Node.js-${floor}%2B-" <<<"${badges}" || {
  echo "readme-check: the toolchain badge does not state package.json's Node.js floor, ${floor}" >&2
  exit 1
}

demo_block='^  <img src="https://raw\.githubusercontent\.com/[^/"]*/[^/"]*/main/\.github/demo\.gif" alt="[^"][^"]*" width="100%" />$'
demo_line=$(grep -n "${demo_block}" "${readme}" | head -1 | cut -d: -f1 || true)
last_badge=$(grep -n '<img src="https://img.shields.io/' "${readme}" | tail -1 | cut -d: -f1 || true)
contents=$(grep -n '^## Contents$' "${readme}" | head -1 | cut -d: -f1 || true)
if [ -z "${demo_line}" ] || [ -z "${last_badge}" ] || [ -z "${contents}" ] ||
  [ "${demo_line}" -lt "${last_badge}" ] || [ "${demo_line}" -gt "${contents}" ]; then
  echo "readme-check: no demo block under the badge row:" >&2
  echo '  <img src="https://raw.githubusercontent.com/<owner>/<repo>/main/.github/demo.gif" alt="what the demo shows" width="100%" />' >&2
  exit 1
fi
[ -f .github/demo.gif ] || { echo "readme-check: .github/demo.gif is missing; run make demo" >&2; exit 1; }

missing=0
while IFS= read -r target; do
  path=${target%%#*}
  [ -z "${path}" ] && continue
  if [ ! -e "${path}" ]; then
    echo "readme-check: links to ${path}, which does not exist" >&2
    missing=1
  fi
done < <(grep -oE '\]\([^)#:]+(#[^)]*)?\)|(href|src)="[^"#:]+"' <<<"${outside_code}" |
  sed -E 's/^\]\(//; s/\)$//; s/^(href|src)="//; s/"$//' | sort -u)
[ "${missing}" -eq 0 ] || exit 1

echo "readme-check: ${readme} follows the template (${project})"
