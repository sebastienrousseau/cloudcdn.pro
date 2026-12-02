# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT
#
# ClusterFuzzLite container image for CloudCDN security parser fuzzing
# (sanitizeSvg, parseCookies, hmacVerify). Base image is pinned by SHA-256
# digest for OpenSSF Scorecard Pinned-Dependencies compliance.

FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c

WORKDIR /src/cloudcdn
COPY fuzz ./fuzz
COPY functions ./functions
COPY .clusterfuzzlite/build.sh /src/build.sh
