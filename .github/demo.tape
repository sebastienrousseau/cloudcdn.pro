# SPDX-License-Identifier: Apache-2.0 OR MIT
# Renders .github/demo.gif with VHS (https://github.com/charmbracelet/vhs).
# Run `make demo` from a local checkout after `make install`.
# Every command runs against committed repository files with zero network calls.

Output .github/demo.gif

Set Shell "bash"
Set FontSize 15
Set Width 1400
Set Height 560
Set Padding 20
Set TypingSpeed 22ms
Set Theme "Dracula"

Hide
Type "export PS1='$ ' COLUMNS=120 NO_COLOR=0 && clear"
Enter
Show

Type "# 1. Index tenant and stock assets and generate TypeScript path definitions"
Enter
Type "npm run build:manifest"
Enter
Sleep 2s

Type "# 2. Mint an HMAC-SHA256 time-limited asset URL locally with Stratos CLI"
Enter
Type "SIGNED_URL_SECRET=demo-secret CLOUDCDN_URL=https://cloudcdn.pro node cdn/en/dist/stratos/stratos.mjs signed /clients/cloudcdn/v1/logos/cloudcdn.svg --expires 1893456000"
Enter
Sleep 2.5s

Type "# 3. Run the Model Context Protocol (MCP) server verification suite"
Enter
Type "npm --prefix mcp test"
Enter
Sleep 4s
