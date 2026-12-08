// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Parse the JSON payload of a tool result, skipping the leading
 * untrusted-data note line.
 *
 * @param {{ content: Array<{ text: string }> }} result
 * @returns {unknown}
 */
export function parseResult(result) {
  const text = result.content[0].text;
  return JSON.parse(text.slice(text.indexOf('\n') + 1));
}
