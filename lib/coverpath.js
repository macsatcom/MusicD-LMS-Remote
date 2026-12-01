// @ts-check
"use strict";
/*
 * coverpath.js — where Lyrion serves a cover at a size (moved out of lib/lms.js for the plugin's port, bug-list item 70):
 * an LMS cover id at /music/<id>/cover_<S>x<S>_o.jpg; a "url-<base64url>" key (a remote artwork_url, lib/lms.js coverKey)
 * through LMS's imageproxy, which fetches, caches and resizes it: /imageproxy/<uri-escaped url>/image_<S>x<S>_o.jpg
 * (Slim::Web::ImageProxy::proxiedImage; mode `o` scales to the width). Lyrion does every resize. The plugin's copy is
 * lms-plugin/MallardHelper/ApiImages.pm, held to this one by lib/plugin-parity-apps.test.js.
 */

/**
 * A cover's path on Lyrion at [size] (clamped 32–2000).
 * @param {any} coverId @param {number} [size] @returns {string}
 */
function coverPath(coverId, size = 300) {
  const s = Math.max(32, Math.min(2000, Math.round(size)));
  const id = String(coverId || "unknown");
  if (id.startsWith("url-")) {
    let remote = "";
    try { remote = Buffer.from(id.slice(4), "base64url").toString("utf8"); } catch (e) { /* fall through */ }
    if (remote) return `/imageproxy/${encodeURIComponent(remote)}/image_${s}x${s}_o.jpg`;
  }
  return `/music/${id}/cover_${s}x${s}_o.jpg`;
}

/** The size /api/image serves: ?size=, 64–1200, 400 when not given. @param {any} size @returns {number} */
const imageSize = (size) => Math.max(64, Math.min(1200, parseInt(size || "400", 10)));

module.exports = { coverPath, imageSize };
