// @ts-check
"use strict";
/*
 * helper-pack.js — Mallard helper at its fixed public address (owner): the project's website (GitHub Pages, docs/ on
 * main) serves docs/helper/repo.xml and docs/helper/MallardHelper.zip, the same zip the server itself serves
 * (lib/lmshelper.js pack: the same files make the same bytes, so the sha1 in repo.xml holds). Run it after changing
 * lms-plugin/MallardHelper: `npm run helper:pack`. `--check` only says whether docs/helper is out of date (the test does
 * the same, so a plugin change that isn't packed fails `npm test`).
 * `--test <dir> [<published version> <published sha1>]` writes the TEST channel's pair into <dir> instead (helper-test.yml):
 * a TEST BUILD of install.xml's version (the next release's), numbered one up from what the channel holds (owner, 5 Dec:
 * 1.6.66t1, t2 …, never a release number per change), its repo.xml naming the zip on the rolling `mallard-helper-test`
 * pre-release. Prints "VERSION SHA1", or "same" when the plugin is the one published; exits 1 when it can't be newer.
 */
const fs = require("fs");
const path = require("path");
const { pack, repoXml, lyrionOrder, PUBLIC, TEST } = require("../lib/lmshelper");

const OUT = path.join(__dirname, "..", "docs", "helper");

/** What docs/helper should hold. @returns {Record<string, Buffer>} */
function wanted() {
  const p = pack();
  return { "MallardHelper.zip": p.zip, "repo.xml": Buffer.from(repoXml("", p, PUBLIC.zip)) };
}

/**
 * The next test build's number for install.xml's [base] after [published] (what the channel holds): one up from a test
 * build of the same base, else 1 — refused when that would not be newer to Lyrion (base already published, or older).
 * @param {string} base @param {string} published @returns {{ n?: number, error?: string }}
 */
function testNext(base, published) {
  const m = published ? new RegExp("^" + base.replace(/\./g, "\\.") + "t(\\d+)$").exec(published) : null;
  if (m) return { n: Number(m[1]) + 1 };
  if (published && /^[\d.]+(t\d+)?$/.test(published) && lyrionOrder(base + "t1", published) <= 0)
    return { error: `the channel holds ${published}, and ${base}t1 wouldn't be newer to Lyrion: raise install.xml, Plugin.pm and helper.t to the next release's version` };
  return { n: 1 };
}

/**
 * The test channel's pair after [published]/[publishedSha] (the channel's repo.xml now; "" when empty): { same: true }
 * when the plugin packs to the published zip again, else the next test build, its repo.xml naming the rolling pre-release.
 * @param {string} published @param {string} publishedSha
 * @returns {{ same?: boolean, error?: string, version?: string, sha1?: string, files?: Record<string, Buffer> }}
 */
function testBuild(published, publishedSha) {
  const base = pack().version;
  if (published && publishedSha && published.startsWith(base + "t") && pack(undefined, published).sha1 === publishedSha) return { same: true };
  const next = testNext(base, published);
  if (next.error) return { error: next.error };
  const p = pack(undefined, base + "t" + next.n);
  return { version: p.version, sha1: p.sha1, files: { "MallardHelper.zip": p.zip, "repo.xml": Buffer.from(repoXml("", p, TEST.zip)) } };
}

/** The files in docs/helper that differ from what the plugin packs to (empty when up to date). */
function stale() {
  return Object.entries(wanted()).filter(([n, b]) => { try { return !fs.readFileSync(path.join(OUT, n)).equals(b); } catch (e) { return true; } }).map(([n]) => n);
}

if (require.main === module) {
  const t = process.argv.indexOf("--test");
  if (t > 0) {
    const out = process.argv[t + 1];
    if (!out) { console.error("usage: helper-pack.js --test <dir> [<published version> <published sha1>]"); process.exit(2); }
    const b = testBuild(process.argv[t + 2] || "", process.argv[t + 3] || "");
    if (b.same) { console.log("same"); process.exit(0); }
    if (b.error || !b.files) { console.error(b.error); process.exit(1); }
    fs.mkdirSync(out, { recursive: true });
    for (const [name, data] of Object.entries(b.files)) fs.writeFileSync(path.join(out, name), data);
    console.log(b.version + " " + b.sha1);
    process.exit(0);
  }
  if (process.argv.includes("--check")) {
    const s = stale();
    console.log(s.length ? "docs/helper is out of date: " + s.join(", ") + " — run npm run helper:pack" : "docs/helper is up to date");
    process.exit(s.length ? 1 : 0);
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [n, b] of Object.entries(wanted())) fs.writeFileSync(path.join(OUT, n), b);
  console.log("docs/helper written: " + PUBLIC.repo);
}

module.exports = { wanted, stale, testBuild, testNext, OUT };
