// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// The directories and root files `scripts/build-public.mjs` deploys
// (PUBLIC_PATHS, less the `_headers`, `_redirects` and `_routes.json`
// control files, which are never served). A test keeps the two in step.
const DEPLOYED_DIRS = ["/cdn/", "/clients/", "/stocks/"];
const DEPLOYED_FILES = new Set(["/manifest.json", "/BingSiteAuth.xml"]);

/**
 * True when a path lies in the tree the build deploys. The middleware
 * hands only these to Pages: for any other path Pages' asset layer can
 * still answer with a copy a past deployment held (repository files such
 * as /wrangler.toml stayed live that way after v0.0.31 stopped
 * deploying them), and a zone purge does not reach that layer.
 * @param {string} path
 */
export function isDeployedPath(path) {
  return DEPLOYED_FILES.has(path) || DEPLOYED_DIRS.some((dir) => path.startsWith(dir));
}
