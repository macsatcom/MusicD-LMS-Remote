"use strict";
// public/lms-embed.css on LMS's settings pages with Material as the server's skin (the owner's TIDAL page): the
// dropdowns are custom-select's widget, not <select>; Save stays at the foot; the page body is no scroll box of its
// own. Static, as lib/safearea.test.js is: the end-to-end check drew the real page, this pins the rules it needed.
const fs = require("fs");
const path = require("path");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const css = fs.readFileSync(path.join(__dirname, "..", "public", "lms-embed.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every standalone rule for [sel] (exact selector text), its declarations joined: a selector may have several. */
function rule(sel) {
  const re = new RegExp("(?:^|})\\s*" + sel.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&") + "\\s*\\{([^}]*)\\}", "gm");
  const all = [...css.matchAll(re)].map((m) => m[1].replace(/\s+/g, " "));
  return all.length ? all.join(" ") : null;
}
const has = (sel, decl) => { const r = rule(sel); return r !== null && r.includes(decl); };

ok("a dropdown's visible box is the custom-select opener, in Mallard's field",
  has(".custom-select-opener", "background: #262a2f !important") && has(".custom-select-opener", "border-radius: 12px !important"));
ok("its list is dark too", has(".custom-select-panel", "background: #262a2f !important"));
ok("Save sticks to the foot of the screen", has("#prefsSubmit", "position: sticky !important") && has("#prefsSubmit", "bottom: 0 !important"));
ok("the settings block is not LMS's fixed-height box", has("#innerSettingsBlock", "height: auto !important"));
ok("the body is no scroll box of its own (overflow-x clip, never hidden), or sticky never reaches the screen",
  has("body", "overflow-x: clip !important") && !/body\s*\{[^}]*overflow-x:\s*hidden/.test(css));
ok("a short page's Save sits at the foot too: the page is a column the screen's height, the settings taking the room",
  has("body", "min-height: 100vh !important") && has("body", "flex-direction: column !important") && has("#innerSettingsBlock", "flex: 1 0 auto !important"));

console.log(`\n${pass}/${pass + fail} LMS embed style tests passed.`);
process.exit(fail ? 1 : 0);
