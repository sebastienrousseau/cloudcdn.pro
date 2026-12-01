# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Developer task runner for cloudcdn.pro (see DEVELOPMENT.md and AGENTS.md).
# Note: Never remove **/dist/ in clean targets — cdn/en/dist/, functions/dist/,
# and scripts/dist/ are tracked source directories for the /dist/ marketplace.

.DEFAULT_GOAL := help

.PHONY: help install check test coverage mcp-test lint docs-lint audit build visual demo clean

help: ## Show available developer targets
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make <target>\n\nTargets:\n"} /^[a-zA-Z0-9_-]+:.*##/ { printf "  %-14s %s\n", $$1, $$2 } END { printf "\n" }' $(MAKEFILE_LIST)

install: ## Install deterministic root and MCP dependencies
	npm ci
	npm --prefix mcp ci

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

lint: ## Run ESLint with per-function complexity and Halstead ceilings
	npm run lint

docs-lint: ## Validate canonical README template and Markdown lint rules
	bash scripts/readme-check.sh
	npx --yes markdownlint-cli2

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
