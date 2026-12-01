// SPDX-License-Identifier: Apache-2.0 OR MIT

// ESM wrapper around ./index.cjs — see that file for rationale.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cjsSpawn = require('./index.cjs');

export const spawn = cjsSpawn.spawn;
export const sync = cjsSpawn.sync;
export default cjsSpawn;
