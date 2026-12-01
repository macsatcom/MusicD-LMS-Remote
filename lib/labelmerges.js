// @ts-check
"use strict";
// MERGING LABEL TILES (bug-list item 70, Step 5): the rule the Labels screen's merge follows, shared by lib/labels.js and
// held to the plugin's Labels.pm mergeEntries by lib/plugin-parity-apps.test.js. Change one, change both.

/**
 * Merge items [target, ...sources] into [merges] (sourceKey → { targetKey, targetDisplay, sourceDisplay }), in place:
 * each source's albums then list under the target. A source that is the target, or has no key, is passed over.
 * @param {Map<string, {targetKey: string, targetDisplay: string, sourceDisplay: string}>} merges
 * @param {any} items
 * @returns {{ok: true} | {ok: false, error: string}}
 */
function mergeInto(merges, items) {
  if (!Array.isArray(items) || items.length < 2) return { ok: false, error: "Need at least 2 labels" };
  const [target, ...sources] = items;
  if (!target || !target.key || !target.display) return { ok: false, error: "Invalid target" };
  for (const src of sources) {
    if (!src || !src.key || String(src.key) === String(target.key)) continue;
    merges.set(String(src.key), { targetKey: target.key, targetDisplay: target.display, sourceDisplay: src.display || src.key });
  }
  return { ok: true };
}

module.exports = { mergeInto };
