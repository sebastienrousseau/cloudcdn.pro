# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# Container image for @sebastienrousseau/cloudcdn-mcp (stdio MCP server).
# Base image is pinned by multi-arch manifest SHA-256 digest for OpenSSF
# Scorecard Pinned-Dependencies compliance.

FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c

LABEL org.opencontainers.image.title="cloudcdn-mcp" \
      org.opencontainers.image.description="Model Context Protocol (MCP) server for CloudCDN" \
      org.opencontainers.image.source="https://github.com/sebastienrousseau/cloudcdn.pro" \
      org.opencontainers.image.licenses="Apache-2.0 OR MIT"

WORKDIR /app

COPY mcp/package.json mcp/package-lock.json ./
COPY mcp/vendor ./vendor

RUN npm ci --omit=dev --ignore-scripts \
 && npm cache clean --force

COPY mcp/index.js mcp/server.js mcp/README.md mcp/LICENSE-APACHE mcp/LICENSE-MIT ./
COPY mcp/lib ./lib

ENV NODE_ENV=production
USER node

ENTRYPOINT ["node", "/app/index.js"]
