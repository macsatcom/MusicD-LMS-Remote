// @ts-check
/*
 * moved.js — THE MOVE, FOLLOWED on the web (bug-list item 70, Step 80; Mallard's MoveFollow.kt): a server that has moved
 * everything into Lyrion and retired answers /api/status with { retired, moved_to } and every other API with 410; this
 * page then goes to Mallard in Lyrion (moved_to + "/mallard/") by itself — straight there, not to the old server's own
 * page, which a cached copy of this page would only loop back from. A plugin menu's expired token is a 410 too: only a
 * 410 that says `retired` is followed.
 */
(() => {
  "use strict";
  /** @type {any} */ const w = window;
  let gone = false;
  const follow = (/** @type {any} */ j) => {
    if (gone || !j || !j.retired || !j.moved_to || !/^https?:\/\//i.test(String(j.moved_to))) return;
    gone = true;
    location.replace(String(j.moved_to).replace(/\/+$/, "") + "/mallard/");
  };
  const plain = w.fetch.bind(w);
  w.fetch = async (/** @type {any} */ input, /** @type {any} */ init) => {
    const res = await plain(input, init);
    if (res.status === 410) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (/(^|\/)api\//.test(url)) res.clone().json().then(follow, () => {});
    }
    return res;
  };
  plain("/api/status", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(follow, () => {});
})();
