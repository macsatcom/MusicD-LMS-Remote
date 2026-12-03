"use strict";
// A REMOVED SERVICE'S ALBUMS (bug-list item 159): once Lyrion's plugin for TIDAL (or Qobuz) is gone, its albums stay in
// Lyrion's library and can't play. The online library's answer says so — only when the services' list is an ANSWER (a
// service missing from it is not installed; an unknown list says nothing) — and offers Clear, which only the Mallard
// Plugin does (lms-plugin/test/leftovers.t holds the clearing itself). The server and the plugin say the same; both apps
// draw the button and ask the same question first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const OL = require("./onlinelib");
const SV = require("./services");

const perl = (/** @type {any[]} */ calls) => JSON.parse(execFileSync("perl", [path.join(__dirname, "..", "lms-plugin", "test", "parity.pl")], { input: JSON.stringify(calls) }).toString("utf8"));
const label = (/** @type {string} */ t) => SV.SERVICE_LABEL[t] || t;
const PREFS = { olState: "enabled", qobuz: "1", tidal: "1", purchases: "0" };
const recs = [...Array(98)].map(() => ({ source: "tidal" })).concat([{ source: "qobuz" }, {}]);

test("TIDAL's plugin gone with 98 of its albums in the library: said, and Clear offered", () => {
  const a = OL.answer(recs, PREFS, [{ tag: "qobuz", installed: true }], label, 5, true);
  const tidal = a.services.find((s) => s.tag === "tidal");
  assert.equal(tidal.installed, false);
  assert.equal(tidal.clear, true);
  assert.equal(tidal.problem, true);
  assert.equal(tidal.say, "98 TIDAL albums are still in Lyrion’s library, but the TIDAL plugin isn’t installed, so they can’t play. Clear them to take them out.");
  const qobuz = a.services.find((s) => s.tag === "qobuz");
  assert.ok(!("clear" in qobuz), "Qobuz is installed: nothing to clear");
});

test("never offered when the list isn't an answer, the plugin is there, or nothing is left", () => {
  const t = (/** @type {any} */ a) => a.services.find((/** @type {any} */ s) => s.tag === "tidal");
  assert.ok(!("clear" in t(OL.answer(recs, PREFS, [], label, 5))), "the services not known yet");
  assert.ok(!("clear" in t(OL.answer(recs, PREFS, [{ tag: "tidal", installed: true }], label, 5, true))), "installed");
  assert.ok(!t(OL.answer([{}], PREFS, [], label, 5, true))?.clear, "none left");
  assert.equal(OL.goneSay("Qobuz", 1).say, "1 Qobuz album is still in Lyrion’s library, but the Qobuz plugin isn’t installed, so it can’t play. Clear it to take it out.");
});

test("the plugin answers the same", () => {
  const LISTS = [[], [{ tag: "qobuz", installed: true }], [{ tag: "tidal", installed: true }], [{ tag: "tidal", installed: false }]];
  const calls = [], want = [];
  for (const l of LISTS) for (const rs of [recs, [{}], [{ source: "qobuz" }]]) for (const known of [false, true]) {
    calls.push({ module: "Services", fn: "onlineAnswer", args: [rs, PREFS, l, 5, known ? 1 : 0] });
    want.push(OL.answer(rs, PREFS, l, label, 5, known));
  }
  assert.deepEqual(perl(calls), want);
  assert.deepEqual(perl([{ module: "Services", fn: "goneSay", args: ["TIDAL", 98] }, { module: "Services", fn: "goneSay", args: ["Qobuz", 1] }]),
    [OL.goneSay("TIDAL", 98), OL.goneSay("Qobuz", 1)]);
});

test("both apps draw Clear and ask the same question first", () => {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const web = read("public/online-clear.js");
  const ask = /const ask = \(name, n\) => (.+);\n/.exec(web);
  assert.ok(ask, "the web's question");
  const webAsk = new Function("name", "n", "return " + ask[1])("TIDAL", 98);
  const kt = read("android/core/src/test/kotlin/com/musicd/mallard/client/SettingsTest.kt");
  const m = /"(Take the 98 TIDAL[^"]+)"/.exec(kt);
  assert.ok(m, "Mallard's question, as its test holds it");
  assert.equal(webAsk, m[1].replace(/\\u2019/g, "’"));
  assert.ok(/\/api\/library\/online\/clear/.test(web) && /__onlineClear/.test(read("public/app.js")) && /online-clear\.js/.test(read("public/index.html")), "the web page draws it");
  const lms = read("android/app/src/main/java/com/musicd/mallard/SettingsLms.kt");
  assert.ok(/\/api\/library\/online\/clear/.test(lms) && /clearAsk/.test(lms), "Mallard draws it");
});
