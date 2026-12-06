"use strict";
/* The wall display's bottom strip is Now playing's (bug-list item 248, the owner: "Change the progress bar to match
 * mallards now playing screen style" and "the wall display font style to the now playing screens"): the track in the
 * serif, the artist in brass, the album under it, and Mallard's level meter — the same segments as hifi.css's — with the
 * times beneath it. Read from the files, so the wall can't drift from Now playing's own rules. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
const css = pub("display.css"), hifi = pub("hifi.css"), html = pub("display.html"), js = pub("display.js"), style = pub("style.css");

let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok - " + name); }
  catch (e) { failed++; console.log("not ok - " + name + "\n  " + e.message); }
}
/** The body of the rule whose selector is exactly [sel] (standalone, as written). */
function rule(src, sel) {
  const m = src.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${sel} not found`);
  return m[1];
}
/** A token's value in the Mallard palette block of style.css. */
const mallard = (name) => {
  const block = style.slice(style.indexOf('[data-palette="hifi"]'));
  return (block.match(new RegExp(`--${name}:\\s*([^;]+);`)) || [])[1].trim();
};

test("the track in Now playing's serif", () => {
  const r = rule(css, ".bb-title");
  assert.ok(/font-family:\s*var\(--font-display\)/.test(r) && /font-weight:\s*400/.test(r), r);
  assert.ok(/@font-face \{ font-family: "Young Serif"/.test(css), "the serif is loaded");
  assert.ok(/--font-display: "Young Serif"/.test(css));
});

test("the artist in brass, the album dim under it, as Now playing's", () => {
  assert.ok(/color:\s*var\(--accent-text\)/.test(rule(css, ".bb-artist")) && /font-weight:\s*600/.test(rule(css, ".bb-artist")));
  assert.ok(/color:\s*var\(--text-dim\)/.test(rule(css, ".bb-album")));
  assert.ok(/bbArtist\.textContent = np\.line2 \|\| ""; bbAlbum\.textContent = np\.line3 \|\| "";/.test(js), "display.js writes the artist and the album apart");
  assert.ok(html.indexOf('id="bb-artist"') < html.indexOf('id="bb-album"'), "the album under the artist");
});

test("the progress is Mallard's level meter: hifi.css's segments, brass over the unlit ones", () => {
  const seg = hifi.match(/\.mt-progress \{[^}]*?mask-image: (repeating-linear-gradient\([^;]+\));/);
  assert.ok(seg, "hifi.css's meter pattern");
  const track = rule(css, ".bb-track");
  assert.ok(track.includes(`mask-image: ${seg[1]};`), "the wall's track has the same segments");
  assert.ok(/background:\s*var\(--meter-off\)/.test(track));
  assert.ok(/background:\s*var\(--accent\)/.test(rule(css, ".bb-fill")));
});

test("the times under the meter, elapsed left and length right", () => {
  const strip = html.slice(html.indexOf('class="bb-progress"'));
  assert.ok(strip.indexOf('class="bb-track"') < strip.indexOf('class="bb-times"'), "times after the track");
  assert.ok(strip.indexOf('id="bb-cur"') < strip.indexOf('id="bb-tot"'));
  assert.ok(/justify-content:\s*space-between/.test(rule(css, ".bb-times")));
});

test("the wall's tokens are the Mallard palette's", () => {
  for (const t of ["bg", "text", "text-dim", "text-faint", "accent", "accent-text", "accent-soft", "meter-off", "glass-edge", "bg-veil"]) {
    const m = css.match(new RegExp(`--${t}:\\s*([^;]+);`));
    assert.ok(m, `--${t} missing from display.css`);
    assert.strictEqual(m[1].trim(), mallard(t), `--${t}`);
  }
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
