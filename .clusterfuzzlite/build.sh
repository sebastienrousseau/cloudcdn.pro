#!/bin/sh -eu
# SPDX-FileCopyrightText: 2026 Sebastien Rousseau
# SPDX-License-Identifier: Apache-2.0 OR MIT

mkdir -p "${OUT}/cloudcdn/fuzz" "${OUT}/cloudcdn/functions"
cp -R /src/cloudcdn/fuzz/* "${OUT}/cloudcdn/fuzz/"
cp -R /src/cloudcdn/functions/* "${OUT}/cloudcdn/functions/"

cat > "${OUT}/fuzz_security_parsers" <<'EOF'
#!/bin/sh -eu
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
exec node "${DIR}/cloudcdn/fuzz/replay.mjs"
EOF

chmod +x "${OUT}/fuzz_security_parsers"
