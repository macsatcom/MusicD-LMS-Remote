"use strict";
// The queue's handover switches (bug-list item 219) say the same in both apps (owner rule: the two apps MIRROR each
// other): the web's public/transfer-prefs.js WORDS and Mallard's core Handover.WORDS (Handover.kt) hold the same keys and
// the same text, and the web page's switches are the plugin's (/api/settings/transfer) with the same defaults.
const fs = require("fs"), path = require("path");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }

const root = path.join(__dirname, "..");
const web = fs.readFileSync(path.join(root, "public", "transfer-prefs.js"), "utf8");
const kt = fs.readFileSync(path.join(root, "android", "core", "src", "main", "kotlin", "com", "musicd", "mallard", "client", "Handover.kt"), "utf8");

/** The "key" … "text" pairs of one block of [src], each pair on a line. @param {string} src @param {RegExp} pair */
function pairs(src, pair) {
  const out = new Map();
  for (const line of src.split("\n")) { const m = line.match(pair); if (m) out.set(m[1], JSON.parse(`"${m[2]}"`)); }
  return out;
}
const webBlock = web.slice(web.indexOf("const WORDS = {"), web.indexOf("};", web.indexOf("const WORDS = {")));
const ktBlock = kt.slice(kt.indexOf("val WORDS: Map<String, String> = mapOf("), kt.indexOf("\n    )", kt.indexOf("val WORDS")));
const w = pairs(webBlock, /^\s*"([\w.]+)":\s*"((?:[^"\\]|\\.)*)",?\s*$/);
const k = pairs(ktBlock, /^\s*"([\w.]+)" to "((?:[^"\\]|\\.)*)",?\s*$/);

ok("both apps carry the words", w.size >= 13 && k.size >= 13);
ok("the same keys", [...w.keys()].sort().join() === [...k.keys()].sort().join());
for (const [key, text] of k) ok(`"${key}" says the same`, w.get(key) === text);
ok("the owner's names for the switches", k.get("out") === "Transfer Queue (last playing zone)" && k.get("stop") === "Stop Transfer Zone Playing"
  && k.get("in") === "Away from Home Transfer Queue");
ok("nothing promises that music starts by itself", [...k.values()].every((t) => !/starts playing|plays at once/i.test(t)));

// The defaults the web page assumes are the plugin's (Transfer.pm settings) and core Handover.Prefs's.
const pm = fs.readFileSync(path.join(root, "lms-plugin", "MallardHelper", "Transfer.pm"), "utf8");
ok("the plugin's defaults: out on, stopHome off, in on", /out => \$flag->\(\$t->\{out\}, 1\), stopHome => \$flag->\(\$t->\{stopHome\}, 0\), in => \$flag->\(\$t->\{in\}, 1\)/.test(pm));
ok("the web's defaults the same", /out: j\.out !== false, stopHome: j\.stopHome === true, in: j\.in !== false/.test(web));
ok("core's defaults the same", /Prefs\(val out: Boolean = true, val stopHome: Boolean = false, val back: Boolean = true/.test(kt));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
