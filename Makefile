# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Developer task runner for cloudcdn.pro (see DEVELOPMENT.md and AGENTS.md).
# Note: Never remove **/dist/ in clean targets — cdn/en/dist/, functions/dist/,
# and scripts/dist/ are tracked source directories for the /dist/ marketplace.

.DEFAULT_GOAL := help

.PHONY: help deps install check test coverage mcp-test fuzz completions lint spdx-check docs-lint audit build visual demo clean

help: ## Show available developer targets
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make <target>\n\nTargets:\n"} /^[a-zA-Z0-9_-]+:.*##/ { printf "  %-14s %s\n", $$1, $$2 } END { printf "\n" }' $(MAKEFILE_LIST)

deps: ## Install deterministic root and MCP dependencies
	npm ci
	npm --prefix mcp ci

ifndef GNUMAKEFILE_FHS
install: deps ## Alias for deps when invoked via Makefile
endif

check: ## Run the full local validation gate (lint, README, variants, audits, coverage)
	npm run check

test: ## Run root and MCP unit/integration test suites
	npm test
	npm --prefix mcp test

coverage: ## Run root and MCP suites with enforced V8 coverage thresholds
	npm run test:coverage
	npm --prefix mcp run test:coverage

mcp-test: ## Run MCP server test suite with coverage gate
	npm --prefix mcp run test:coverage

fuzz: ## Replay security parser corpus and deterministic fuzz mutations
	npm run test:fuzz

completions: ## Generate bash, zsh, and fish completions for cloudcdn-mcp
	@mkdir -p /tmp/cloudcdn-completions
	node mcp/index.js --completions bash > /tmp/cloudcdn-completions/cloudcdn-mcp.bash
	node mcp/index.js --completions zsh  > /tmp/cloudcdn-completions/_cloudcdn-mcp
	node mcp/index.js --completions fish > /tmp/cloudcdn-completions/cloudcdn-mcp.fish

lint: ## Run ESLint with per-function complexity and Halstead ceilings
	npm run lint

spdx-check: ## Verify per-file SPDX copyright and license headers across source files
	npm run lint:spdx

docs-lint: ## Validate canonical README template, links, Markdown lint, and MkDocs manual
	bash scripts/readme-check.sh
	node scripts/link-check.mjs
	npx --yes markdownlint-cli2
	@if command -v mkdocs >/dev/null 2>&1; then \
		NO_MKDOCS_2_WARNING=1 mkdocs build --strict --site-dir /tmp/cloudcdn-mkdocs && rm -rf /tmp/cloudcdn-mkdocs; \
	fi

audit: ## Run npm security audits across root and MCP lockfiles
	npm run test:audit
	npm --prefix mcp audit --audit-level=high

build: ## Rebuild social cards, asset manifest, locales, Tailwind CSS, and Skeletonic CSS
	npm run build:all

visual: ## Run Playwright visual regression suite
	npm run test:visual

demo: ## Render .github/demo.gif from .github/demo.tape via VHS
	vhs .github/demo.tape

clean: ## Remove generated test and coverage reports (preserves /dist/ marketplace)
	rm -rf coverage mcp/coverage playwright-report test-results
