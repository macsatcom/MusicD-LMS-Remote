"use strict";
// The volume at the foot of the zone picker, and the phone mini player's next (bug-list item 257): public/zone-volume.js
// moves the page's ONE volume panel into the picker while it is open (never for a fixed zone) and back into its sheet;
// public/mini-skip.js sends next to the chosen zone; the pages load both and the phone's stylesheet lays the bar out.
// Run on a small stand-in for the DOM (classes, parents, attributes, MutationObserver flushed by hand).
const fs = require("fs"), path = require("path"), vm = require("vm");

let pass = 0, fail = 0;
function ok(label, cond) { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } }
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, "public", f), "utf8");

class El {
  constructor(cls = "") { this.children = []; this.parentElement = null; this.disabled = false; this.dataset = {}; this.listeners = {}; this._cls = new Set(cls.split(" ").filter(Boolean));
    const self = this; this.classList = { contains: (c) => self._cls.has(c), add: (c) => { self._cls.add(c); self.touch(); }, remove: (c) => { self._cls.delete(c); self.touch(); },
      toggle: (c, on) => { if (on === undefined ? !self._cls.has(c) : on) self._cls.add(c); else self._cls.delete(c); self.touch(); } }; }
  set className(v) { this._cls = new Set(String(v).split(" ").filter(Boolean)); }
  get className() { return [...this._cls].join(" "); }
  set innerHTML(v) { this._html = v; }
  touch() { pending.add(this); }
  appendChild(c) { if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = this; this.children.push(c); return c; }
  get lastElementChild() { return this.children[this.children.length - 1]; }
  querySelector(sel) { const c = sel.replace(/^\./, ""); for (const k of this.children) { if (k._cls.has(c)) return k; const d = k.querySelector(sel); if (d) return d; } return null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
}
const pending = new Set();
let observers = [];
function flush() { for (let i = 0; i < 5 && pending.size; i++) { const hit = [...pending]; pending.clear(); for (const o of observers) if (o.els.some((e) => hit.includes(e))) o.fn(); } }
class MO { constructor(fn) { this.fn = fn; this.els = []; observers.push(this); } observe(el) { this.els.push(el); } }

function page() {
  observers = []; pending.clear();
  const pop = new El("mt-zone-popover hidden"), sheet = new El("mt-vol-popover hidden"), btn = new El("mt-btn"), panel = new El("vol-panel");
  pop.appendChild(new El("np-device-list")); pop.appendChild(new El("zp-view"));
  sheet.appendChild(panel);
  const sandbox = { window: {}, document: { createElement: () => new El(), getElementById: () => null }, MutationObserver: MO };
  vm.runInNewContext(read("zone-volume.js"), sandbox);
  let painted = 0;
  const api = sandbox.window.__zoneVolume.attach(pop, sheet, btn, { paint: () => painted++ });
  flush();
  return { pop, sheet, btn, panel, api, box: pop.lastElementChild, painted: () => painted };
}

{
  const p = page();
  ok("the volume goes last in the picker, under Play on and Group zones", p.box && p.box._cls.has("zone-volume"));
  ok("…hidden while the picker is shut, the panel in its sheet", p.box._cls.has("hidden") && p.panel.parentElement === p.sheet);
  p.pop.classList.remove("hidden"); flush();
  ok("the picker opened: the panel at its foot, shown", p.panel.parentElement === p.box && !p.box._cls.has("hidden"));
  ok("…drawn for the zone as it moves in", p.painted() === 1);
  p.btn.disabled = true; p.btn.touch(); flush();
  ok("a zone fixed at 100% (its button off): no volume in the picker", p.box._cls.has("hidden") && p.panel.parentElement === p.sheet);
  p.btn.disabled = false; p.btn.classList.add("hidden"); flush();
  ok("…nor while the remote hides its button", p.box._cls.has("hidden"));
  p.btn.classList.remove("hidden"); flush();
  ok("its volume back: shown again", !p.box._cls.has("hidden") && p.panel.parentElement === p.box);
  p.sheet.classList.remove("hidden"); flush();
  ok("the volume sheet opened: the panel is its own, the picker gives way", p.panel.parentElement === p.sheet && p.pop._cls.has("hidden"));
  p.sheet.classList.add("hidden"); p.pop.classList.remove("hidden"); flush();
  ok("the picker again", p.panel.parentElement === p.box);
  p.pop.classList.add("hidden"); flush();
  ok("the picker shut: the panel back in its sheet", p.panel.parentElement === p.sheet && p.box._cls.has("hidden"));
}
{
  const sandbox = { window: {}, document: { createElement: () => new El(), getElementById: () => null }, MutationObserver: MO };
  vm.runInNewContext(read("zone-volume.js"), sandbox);
  ok("a page without a sheet or a panel: nothing attached", sandbox.window.__zoneVolume.attach(new El(), new El(), new El()) === null);
}

// mini-skip.js: next to the chosen zone
{
  const btn = new El("mt-btn mt-skip"); btn.dataset.mtSkip = "next";
  const sent = [];
  const sandbox = { window: { __selectedZoneId: () => "02:6d:ef:2f:e9:a7" }, document: { querySelectorAll: () => [btn] },
    fetch: (url, o) => { sent.push([url, JSON.parse(o.body)]); return Promise.resolve({}); } };
  vm.runInNewContext(read("mini-skip.js"), sandbox);
  btn.listeners.click[0]({ stopPropagation() {} });
  ok("next goes to /api/control for the chosen zone", sent.length === 1 && sent[0][0] === "/api/control" && sent[0][1].command === "next" && sent[0][1].zone_or_output_id === "02:6d:ef:2f:e9:a7");
  sandbox.window.__selectedZoneId = () => "";
  btn.listeners.click[0]({ stopPropagation() {} });
  ok("…nothing without a zone", sent.length === 1);
}

// The pages and the stylesheet.
const html = read("index.html"), shelf = read("shelf.html"), touch = read("touch-layout.css"), views = read("zone-views.css");
const bar = html.slice(html.indexOf('id="mini-transport"'), html.indexOf('id="mt-zone-popover"'));
ok("the bar: play/pause, next, the cover and the track, then the zone", bar.indexOf('id="mt-playpause"') < bar.indexOf('id="mt-next"') && bar.indexOf('id="mt-next"') < bar.indexOf('class="mt-info"') && bar.indexOf('class="mt-info"') < bar.indexOf('id="mt-zone"'));
ok("next is a skip button", /id="mt-next"[^>]*data-mt-skip="next"/.test(bar));
ok("index.html loads zone-volume.js after zone-views.js, and mini-skip.js", html.indexOf("/zone-volume.js") > html.indexOf("/zone-views.js") && html.includes('src="/mini-skip.js"'));
ok("shelf.html loads zone-volume.js before shelf-player.js attaches it", shelf.indexOf("/zone-volume.js") > shelf.indexOf("/zone-views.js") && shelf.indexOf("/zone-volume.js") < shelf.indexOf("/shelf-player.js"));
ok("the skip is hidden but on a phone", /^\.mt-skip \{ display: none; \}/m.test(touch));
const phoneRule = touch.slice(touch.indexOf("(pointer: coarse) and (max-height: 599px)"));
ok("a phone (shorter side under 600) shows next", /#mt-next \{ display: inline-flex; \}/.test(phoneRule.slice(0, 400)));
ok("the picker's volume: the slider under the level and its steps", /\.zone-volume \.vol-slide \{ order: 1; flex: 1 0 100%; /.test(views));

// Item 261: the volume is the picker's on every mini player, and one slider — Mallard's — on every screen.
const kt = (f) => fs.readFileSync(path.join(root, "android/app/src/main/java/com/musicd/mallard", f), "utf8");
const picker = read("zone-picker.css"), shelfBar = read("shelf-bar.css");
ok("no mini player shows a volume button, on any screen (hidden by the stylesheet, not its class)", /^\.mini-transport #mt-vol-btn \{ display: none; \}/m.test(views));
ok("…nor the Shelf's bar", /^#mt-vol-btn \{ display: none; \}/m.test(shelfBar));
ok("Now playing keeps its own volume button", !/#np-volbtn[^{]*\{[^}]*display: none/.test(views + touch + read("dock.css")) && html.includes('id="np-volbtn"'));
const track = picker.match(/\.vol-range::-webkit-slider-runnable-track \{[^}]*height: (\d+)px/), thumb = picker.match(/\.vol-range::-webkit-slider-thumb \{[^}]*width: (\d+)px; height: (\d+)px; margin-top: (-?\d+)px/);
ok("the slider draws its own 6 px track (Safari centres a thumb on an unstyled one)", !!track && Number(track[1]) === 6);
ok("…its 22 px thumb lifted onto the track's middle", !!thumb && Number(thumb[2]) === 22 && Number(thumb[3]) === (6 - 22) / 2);
const others = ["hifi.css", "shelf-bar.css", "style.css", "touch-layout.css", "dock.css", "zone-views.css"].filter((f) => /vol-range::-webkit-slider-thumb\s*\{[^}]*margin-top/.test(read(f)));
ok("…and no other stylesheet moves the thumb", others.length === 0);
const zv = kt("ZoneVolume.kt");
const dp = (name) => Number((zv.match(new RegExp("val " + name + " = (\\d+)\\.dp")) || [])[1]);
const colGap = Number((views.match(/\.zone-volume \.vol-panel \{[^}]*column-gap: (\d+)px/) || [])[1]);
const plusGap = Number((views.match(/\.zone-volume \.vol-round:last-child \{ margin-left: (\d+)px; \}/) || [])[1]);
const rowGap = Number((views.match(/\.zone-volume \.vol-panel \{[^}]*row-gap: (\d+)px/) || [])[1]);
ok("the picker's − and + 16 apart, as Mallard's (the owner: \"a slightly bigger space between them\")", dp("STEP_GAP") === 16 && colGap + plusGap === 16);
ok("…lifted 14 clear of the slider, as Mallard's (\"move up slightly from the slider\")", dp("SLIDER_GAP") === 14 && rowGap === 14);
ok("…and the + as far from the menu's edge as the speaker: the panel's padding inside its width (it ran 16 past the edge)", /\.zone-volume \.vol-panel \{[^}]*padding: 0 8px 4px; box-sizing: border-box; \}/.test(views));
const menus = kt("NowPlayingMenus.kt");
ok("Now playing's sheet is Mallard's: the level 26 and the steps 44", /fontSize = 26\.sp/.test(menus) && /size: Dp = 44\.dp/.test(zv) && /^\.vol-num \{[^}]*font-size: 26px/m.test(picker) && /^\.vol-round \{[^}]*width: 44px; height: 44px/m.test(picker));
ok("…across the row, its slider uncapped", /\.np-vol-popover \{\s*left: 0; right: 0;/.test(views) && /\.np-vol-popover \.vol-range \{ max-width: none; \}/.test(views));
ok("Mallard's mini player and Shelf bar: no volume button, the volume at Play on's foot", !/VolumeMenu\(|VolumeSheet\(/.test(kt("MiniPlayer.kt") + kt("ShelfBar.kt")) && /PlayOnMenu\([^\n]*volume = room\.volume/.test(kt("ShelfBar.kt")) && /PlayOnMenu\([^\n]*volume = room\.volume/.test(kt("MiniPlayer.kt")));
ok("…Now playing keeps its own volume button and sheet", /VolumeMenu\(/.test(kt("NowPlayingScreen.kt")) && /VolumeSheet\(/.test(kt("NowPlayingScreen.kt")));

console.log(`\n${pass}/${pass + fail} zone volume tests passed.`);
process.exit(fail ? 1 : 0);
