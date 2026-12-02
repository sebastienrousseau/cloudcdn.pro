# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Unix FHS install contract for @sebastienrousseau/cloudcdn-mcp.
# GNU make reads GNUmakefile before Makefile, so Makefile is included first
# to preserve every developer target (check, test, lint, docs-lint, build, ...).

GNUMAKEFILE_FHS := 1
include Makefile

BINARY_NAME := cloudcdn-mcp
PREFIX ?= /usr/local
DESTDIR ?=
BINDIR = $(DESTDIR)$(PREFIX)/bin
LIBDIR = $(DESTDIR)$(PREFIX)/lib/$(BINARY_NAME)
MANDIR = $(DESTDIR)$(PREFIX)/share/man/man1
DOCDIR = $(DESTDIR)$(PREFIX)/share/doc/$(BINARY_NAME)
BASHCOMPDIR = $(DESTDIR)$(PREFIX)/share/bash-completion/completions
ZSHCOMPDIR = $(DESTDIR)$(PREFIX)/share/zsh/site-functions
FISHCOMPDIR = $(DESTDIR)$(PREFIX)/share/fish/vendor_completions.d
STAGE_BUILD := /tmp/cloudcdn-mcp-dist

.PHONY: manpage install uninstall install-smoke

manpage: ## Generate cloudcdn-mcp(1) roff manual page from CLI definitions
	@mkdir -p $(STAGE_BUILD)
	node mcp/index.js --manpage > $(STAGE_BUILD)/$(BINARY_NAME).1

install: ## Stage FHS install tree (honors PREFIX and DESTDIR)
	@rm -rf $(STAGE_BUILD) && mkdir -p $(STAGE_BUILD)
	node mcp/index.js --manpage > $(STAGE_BUILD)/$(BINARY_NAME).1
	node mcp/index.js --completions bash > $(STAGE_BUILD)/$(BINARY_NAME).bash
	node mcp/index.js --completions zsh  > $(STAGE_BUILD)/_$(BINARY_NAME)
	node mcp/index.js --completions fish > $(STAGE_BUILD)/$(BINARY_NAME).fish
	printf '#!/usr/bin/env sh\nexec node "%s/lib/%s/index.js" "$$@"\n' "$(PREFIX)" "$(BINARY_NAME)" > $(STAGE_BUILD)/$(BINARY_NAME)
	install -d $(BINDIR) $(LIBDIR) $(MANDIR) $(DOCDIR) $(BASHCOMPDIR) $(ZSHCOMPDIR) $(FISHCOMPDIR)
	install -m 0755 $(STAGE_BUILD)/$(BINARY_NAME) $(BINDIR)/$(BINARY_NAME)
	install -m 0755 mcp/index.js $(LIBDIR)/index.js
	install -m 0644 mcp/server.js mcp/package.json $(LIBDIR)/
	cp -R mcp/lib $(LIBDIR)/lib
	@if [ -d mcp/node_modules ]; then cp -R mcp/node_modules $(LIBDIR)/node_modules; fi
	install -m 0644 $(STAGE_BUILD)/$(BINARY_NAME).1 $(MANDIR)/$(BINARY_NAME).1
	install -m 0644 $(STAGE_BUILD)/$(BINARY_NAME).bash $(BASHCOMPDIR)/$(BINARY_NAME)
	install -m 0644 $(STAGE_BUILD)/_$(BINARY_NAME)     $(ZSHCOMPDIR)/_$(BINARY_NAME)
	install -m 0644 $(STAGE_BUILD)/$(BINARY_NAME).fish $(FISHCOMPDIR)/$(BINARY_NAME).fish
	install -m 0644 README.md CHANGELOG.md LICENSE-APACHE LICENSE-MIT SECURITY.md $(DOCDIR)/
	@rm -rf $(STAGE_BUILD)

uninstall: ## Remove installed cloudcdn-mcp files from PREFIX/DESTDIR
	rm -f $(BINDIR)/$(BINARY_NAME)
	rm -rf $(LIBDIR) $(DOCDIR)
	rm -f $(MANDIR)/$(BINARY_NAME).1
	rm -f $(BASHCOMPDIR)/$(BINARY_NAME)
	rm -f $(ZSHCOMPDIR)/_$(BINARY_NAME)
	rm -f $(FISHCOMPDIR)/$(BINARY_NAME).fish

install-smoke: ## Verify staged FHS install tree on a clean DESTDIR
	@rm -rf /tmp/cloudcdn-stage
	@$(MAKE) -f GNUmakefile --no-print-directory install DESTDIR=/tmp/cloudcdn-stage PREFIX=/usr/local
	@set -e; \
	for f in usr/local/bin/$(BINARY_NAME) \
	         usr/local/lib/$(BINARY_NAME)/index.js \
	         usr/local/share/man/man1/$(BINARY_NAME).1 \
	         usr/local/share/bash-completion/completions/$(BINARY_NAME) \
	         usr/local/share/zsh/site-functions/_$(BINARY_NAME) \
	         usr/local/share/fish/vendor_completions.d/$(BINARY_NAME).fish \
	         usr/local/share/doc/$(BINARY_NAME)/README.md; do \
	  test -f "/tmp/cloudcdn-stage/$$f" || { echo "MISSING: $$f" >&2; exit 1; }; \
	done; \
	test -x /tmp/cloudcdn-stage/usr/local/bin/$(BINARY_NAME); \
	node /tmp/cloudcdn-stage/usr/local/lib/$(BINARY_NAME)/index.js --version >/dev/null
	@rm -rf /tmp/cloudcdn-stage
	@echo "install-smoke: staged FHS tree verified"
