"use strict";
// The kinds of release (lib/albumkinds.js), from what Lyrion keeps: its one release type and the compilation flag.
const { KINDS, kindsOf } = require("./albumkinds");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok("Rouen's vocabulary, in its order", same(KINDS.map((k) => k.id), ["album", "ep", "single", "compilation", "live", "soundtrack", "remix", "other"]));
ok("a main album is an Album", same(kindsOf("ALBUM", 0), ["album"]));
ok("EP, single, live, soundtrack, remix", same(["EP", "SINGLE", "LIVE", "SOUNDTRACK", "REMIX"].map((t) => kindsOf(t, 0)), [["ep"], ["single"], ["live"], ["soundtrack"], ["remix"]]));
ok("case and punctuation as Lyrion stores them, and Qobuz's own words", same(kindsOf("ep", null), ["ep"]) && same(kindsOf("Epmini", null), ["ep"]) && same(kindsOf("dj-mix", null), ["remix"]) && same(kindsOf("Best Of", null), ["compilation"]));
ok("a compilation Lyrion calls ALBUM is a Compilation, not an Album", same(kindsOf("ALBUM", 1), ["compilation"]) && same(kindsOf("ALBUM", "1"), ["compilation"]));
ok("a live compilation is both", same(kindsOf("LIVE", 1), ["live", "compilation"]));
ok("a type Lyrion doesn't name for itself is Other", same(kindsOf("BOXSET", 0), ["other"]) && same(kindsOf("DEMO", null), ["other"]));
ok("no type (before Lyrion 8.4): only the compilation flag, else nothing", same(kindsOf(undefined, 1), ["compilation"]) && kindsOf(undefined, 0) === null && kindsOf(null, undefined) === null && kindsOf("", "0") === null);

console.log(`\n${pass}/${pass + fail} album kind tests passed.`);
process.exit(fail ? 1 : 0);
