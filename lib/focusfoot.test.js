// @ts-check
// The Focus sheet's footer (Clear all · Save as Dynamic Playlist · Show albums) shares a phone's width three ways, and
// .action-btn is one centred line that clips: "Save as Dynamic Playlist" showed as "e as Dynamic Pla" (item 152). In
// the footer a label takes two lines, as Mallard's (maxLines 2), instead of being cut at both ends.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "public", "style.css"), "utf8");

/** @param {string} selector */
function rule(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp("(?:^|[}\\n])\\s*" + esc + "\\s*\\{([^}]*)\\}"));
  return m ? m[1] : null;
}

test("the footer's buttons wrap their label instead of clipping it", () => {
  const body = rule(".lib-sheet-foot .action-btn");
  assert.ok(body, "a .lib-sheet-foot .action-btn rule exists");
  assert.match(body, /white-space:\s*normal/);
  assert.match(body, /text-align:\s*center/);
});

test("the rule comes after .action-btn's own nowrap, so it wins", () => {
  const base = css.search(/\n\.action-btn\s*\{/);
  const foot = css.indexOf(".lib-sheet-foot .action-btn");
  assert.ok(base >= 0 && foot > base);
});
