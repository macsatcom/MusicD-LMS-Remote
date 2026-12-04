// site.js — shared by every page: the feature cards' ⓘ, and the Copy buttons beside commands.
// The feature cards' ⓘ buttons: each opens its card's how-to, and closes it again.
document.addEventListener("click", function (e) {
  var btn = e.target.closest && e.target.closest(".card h3 .info");
  if (!btn) return;
  var how = document.getElementById(btn.getAttribute("aria-controls"));
  if (!how) return;
  var open = btn.getAttribute("aria-expanded") !== "true";
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  how.hidden = !open;
});
document.querySelectorAll("[data-copy]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    if (btn.classList.contains("done")) return;
    var text = btn.parentNode.querySelector("pre").textContent;
    // "Copied", and back to "Copy", in the page's language.
    var was = btn.innerHTML;
    var done = function () { btn.textContent = btn.getAttribute("data-copied") || "Copied"; btn.classList.add("done");
      setTimeout(function () { btn.innerHTML = was; btn.classList.remove("done"); }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
  });
});
// THE VERSIONS ARE THE RELEASES MARKED LATEST (owner, 4 Dec). The site is published from that release's tag
// (pages.yml), so the written numbers are already right; this also says them when GitHub can be asked: each
// [data-latest="plugin"|"app"] becomes that version, and a What's new section ([data-plugin]/[data-app]) newer than
// it is hidden.
(function () {
  var api = "https://api.github.com/repos/meltface-80/MusicD-LMS-Remote/releases/";
  var num = function (v) { return String(v || "").replace(/^[^0-9]*/, "").split(".").map(function (n) { return parseInt(n, 10) || 0; }); };
  var newer = function (a, b) { a = num(a); b = num(b); for (var i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); return false; };
  var follow = function (kind, url, pick) {
    if (!document.querySelector("[data-latest='" + kind + "'], [data-" + kind + "]")) return;
    fetch(api + url).then(function (r) { return r.ok ? r.json() : null; }).then(function (rel) {
      var v = rel && pick(rel);
      if (!v) return;
      document.querySelectorAll("[data-latest='" + kind + "']").forEach(function (el) { el.textContent = "v" + v; });
      document.querySelectorAll("[data-" + kind + "]").forEach(function (el) { if (newer(el.getAttribute("data-" + kind), v)) el.hidden = true; });
    }).catch(function () {});
  };
  var after = function (s, word) { var m = new RegExp(word + "\\s+v?([0-9][0-9.]*)", "i").exec(s || ""); return m && m[1]; };
  follow("plugin", "latest", function (r) { return /^v[0-9]/.test(r.tag_name) && r.tag_name.slice(1); });
  follow("app", "tags/mallard-latest", function (r) { return after(r.name, "app"); });
})();
