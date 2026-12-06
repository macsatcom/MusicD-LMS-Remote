"use strict";
// Settings → Audio Devices → a player's page (item 264, owner, 6 Dec: "if I go to a device's audio devices settings … and
// set the volume from fixed 100% to variable it is fine until an update and it reverts to fixed 100%"). A phone's own
// player (02:6d:…) is fixed at 100% by the plugin at every start (Phones.pm _up) and its volume is the phone's, set by
// every device's slider (item 260): Lyrion's Fixed/Variable choice changed nothing and was undone after each update. So a
// phone's page has no Volume control choice, only a row saying the volume is the phone's own — in both apps, with the
// same words (core AudioDevices, AudioDevicesTest). The web page's own copy is run here on a stand-in page.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
let pass = 0, fail = 0;
const ok = (label, cond) => { if (cond) { pass++; console.log("  [PASS]", label); } else { fail++; console.log("  [FAIL]", label); } };

const kt = fs.readFileSync(path.join(root, "android/core/src/main/kotlin/com/musicd/mallard/client/AudioDevices.kt"), "utf8");
const js = fs.readFileSync(path.join(root, "public/audio-devices.js"), "utf8");
for (const name of ["PHONE_VOLUME", "PHONE_VOLUME_INFO"]) {
  const k = kt.match(new RegExp(`const val ${name} = "((?:[^"\\\\]|\\\\.)*)"`));
  const w = js.match(new RegExp(`const ${name} = "((?:[^"\\\\]|\\\\.)*)";`));
  ok(`${name}: the two apps say the same`, !!k && !!w && JSON.parse(`"${k[1]}"`) === JSON.parse(`"${w[1]}"`));
}
ok("core's rule: no digitalVolumeControl for a phone", /fun prefShown\(pref: String, phone: Boolean\): Boolean = !\(phone && pref == "digitalVolumeControl"\)/.test(kt));
const dev = fs.readFileSync(path.join(root, "android/app/src/main/java/com/musicd/mallard/SettingsDevice.kt"), "utf8");
ok("Mallard's page asks it for each pref row", /PREF_ROWS\.filter \{[^}]*AudioDevices\.prefShown\(it\.pref, phone\)/.test(dev));
ok("…and says the phone's own in its place", /if \(phone\) SetupRow\("Volume control"[^\n]*AudioDevices\.PHONE_VOLUME_INFO/.test(dev) && /Text\(AudioDevices\.PHONE_VOLUME,/.test(dev));

// The web page's player page, drawn for a phone and for a Squeezebox from one Lyrion answer.
async function page(id) {
  const els = {};
  const el = () => ({ innerHTML: "", textContent: "", children: [], classList: { contains: () => false }, setAttribute() {}, addEventListener() {} });
  const sandbox = {
    window: {}, console,
    document: { getElementById: (k) => (els[k] = els[k] || el()), addEventListener() {}, querySelector: () => null, activeElement: null },
    setInterval: () => 0, clearInterval() {}, setTimeout, encodeURIComponent,
    fetch: async (url) => ({ ok: true, json: async () => (/\/settings$/.test(url)
      ? { name: "Test", model: "m", power: true, modes: { shuffle: 0, repeat: 0 }, prefs: { replayGainMode: 0, digitalVolumeControl: 0, powerOnResume: "PauseOff-NoneOn" } }
      : { enabled: false }) }),
  };
  sandbox.window.__settingsShow = () => {};
  vm.runInNewContext(js, sandbox);
  sandbox.window.__audioDevices.openDevice(id);
  await new Promise((r) => setTimeout(r, 20));
  return els["ad-dev-body"].innerHTML;
}
(async () => {
  const phone = await page("02:6d:dd:b2:77:23"), box = await page("00:04:20:aa:bb:cc");
  ok("a phone's page: no Fixed/Variable choice", !/data-ad="pref:digitalVolumeControl"/.test(phone) && !/Fixed at 100%/.test(phone));
  ok("…a Volume control row saying it is the phone's own", /Volume control/.test(phone) && phone.includes("The phone&#39;s own"));
  ok("…its other Lyrion settings stay", /data-ad="pref:replayGainMode"/.test(phone) && /data-ad="pref:powerOnResume"/.test(phone));
  ok("a Squeezebox's page keeps the choice", /data-ad="pref:digitalVolumeControl"/.test(box) && !box.includes("The phone&#39;s own"));
  console.log(fail ? `\n${fail} FAILED (${pass} passed)` : `\n${pass}/${pass} Audio Devices checks hold.`);
  process.exit(fail ? 1 : 0);
})();
