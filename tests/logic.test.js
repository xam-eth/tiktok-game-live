// Uji logika headless: muat script dari index.html dengan stub DOM minimal.
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
new vm.Script(script); // cek sintaks

function makeCtx() {
  return new Proxy({}, { get: (t, k) => {
    if (k === "createLinearGradient" || k === "createRadialGradient")
      return () => ({ addColorStop() {} });
    return typeof k === "string" ? (() => {}) : undefined;
  }, set: () => true });
}
function makeEl() {
  return { style: {}, dataset: {}, value: "9", textContent: "", innerHTML: "",
    classList: { toggle() {}, add() {} }, getContext: () => makeCtx() };
}
const els = {};
let frameCb = null;
const sandbox = {
  console, setTimeout, clearTimeout,
  performance: { now: () => 0 },
  requestAnimationFrame: cb => { frameCb = cb; },
  addEventListener() {},
  document: {
    getElementById: id => (els[id] = els[id] || makeEl()),
    querySelectorAll: () => [],
  },
};
els.mapT1 = Object.assign(makeEl(), { value: "9" });
els.mapT2 = Object.assign(makeEl(), { value: "99" });
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const MRL = sandbox.MRL;
assert(MRL, "window.MRL terekspos");

// Normalizer TikFinity (UNVERIFIED — bentuk dugaan defensif)
assert.strictEqual(
  JSON.stringify(MRL.normalizeTikFinity({ event: "chat", data: { uniqueId: "a", comment: "FIRE" } })),
  JSON.stringify({ type: "COMMAND", user: "a", cmd: "FIRE" }));
assert.strictEqual(MRL.normalizeTikFinity({ event: "chat", data: { uniqueId: "a", comment: "halo" } }), null);
assert.strictEqual(MRL.normalizeTikFinity({ event: "gift", data: { uniqueId: "b", diamondCount: 1, repeatCount: 3 } }).tier, 1);
assert.strictEqual(MRL.normalizeTikFinity({ event: "gift", data: { uniqueId: "b", diamondCount: 500 } }).tier, 3);
assert.strictEqual(MRL.normalizeTikFinity({ event: "gift", data: { uniqueId: "b", repeatEnd: false } }), null,
  "streak gift belum selesai tidak diproses");
// Delta like kumulatif anti hitung ganda
MRL.normalizeTikFinity({ event: "like", data: { uniqueId: "c", totalLikeCount: 1000 } });
assert.strictEqual(MRL.normalizeTikFinity({ event: "like", data: { uniqueId: "c", totalLikeCount: 1150 } }).count, 150);
assert.strictEqual(MRL.normalizeTikFinity({ event: "like", data: { uniqueId: "c", totalLikeCount: 1150 } }), null);

// Simulasi frame: speed demo 4x, 100ms/frame => 0,4 dtk game per frame
let t = 0;
const step = n => { for (let i = 0; i < n; i++) { t += 100; const cb = frameCb; frameCb = null; cb(t); } };
step(120); // 24 dtk game: lewat Summoning masuk Battle, simulator aktif
assert(MRL.state.phaseIdx >= 1, "fase maju dari Summoning, dapat " + MRL.state.phaseIdx);
assert(MRL.state.stats.processed > 0, "event simulator diproses");
assert(MRL.state.stats.likes > 0, "like simulator mengisi energi/statistik");

// Gift raksasa tidak boleh menghapus boss: cap 2,5% HP maks
const hpBefore = MRL.state.bossHp, cap = MRL.state.bossMaxHp * 0.025;
MRL.enqueueEvent({ type: "GIFT", user: "sultan", tier: 3, repeat: 10000 });
step(2);
assert(MRL.state.users.get("sultan").gift <= cap &&
       MRL.state.users.get("sultan").gift >= cap - 1,
  "damage gift raksasa dibatasi cap 2,5% HP maks (pembulatan ke bawah)");

// Command cooldown per pengguna: spam FIRE dari user sama dihitung sekali
const dmgBefore = MRL.state.stats.damage, dropBefore = MRL.state.stats.dropped;
for (let i = 0; i < 10; i++) MRL.enqueueEvent({ type: "COMMAND", user: "spammer", cmd: "FIRE" });
step(2);
assert(MRL.state.stats.dropped > dropBefore, "spam command ditolak cooldown");
assert.strictEqual(MRL.state.users.get("spammer").total, 30 * 10,
  "hanya satu FIRE spammer yang kena (30 x skala demo 10)");

// Follow merekrut Guardian, HEAL memulihkan desa
const gBefore = MRL.state.guardians;
MRL.enqueueEvent({ type: "FOLLOW", user: "baru" });
MRL.state.villageHp = 50;
MRL.state.healReadyAt = 0; // isolasi heal penuh dari cooldown global anti-jenuh v0.3
MRL.enqueueEvent({ type: "COMMAND", user: "healer1", cmd: "HEAL" });
step(2);
assert(MRL.state.guardians >= gBefore + 1 && MRL.state.users.has("baru"),
  "follow merekrut Guardian baru (simulator bisa menambah juga)");
assert(MRL.state.users.get("healer1").free >= 120 && MRL.state.villageHp > 46,
  "HEAL memulihkan Village HP (serangan boss bersamaan bisa mengurangi lagi)");

// Ultimate hanya jalan saat crystal penuh, lalu crystal reset
MRL.state.crystal = MRL.state.crystalMax; // crystal adaptif v0.3
const hp2 = MRL.state.bossHp;
MRL.enqueueEvent({ type: "COMMAND", user: "ult1", cmd: "ULTIMATE" });
step(2);
assert(MRL.state.crystal < MRL.state.crystalMax && MRL.state.bossHp < hp2, "Ultimate menghabiskan crystal dan memberi damage");

// Boss mati -> RESULT dengan gelar, lalu raid berikutnya otomatis
MRL.state.bossHp = 10;
MRL.enqueueEvent({ type: "GIFT", user: "finisher", tier: 3, repeat: 1 });
step(2);
assert.strictEqual(MRL.state.phaseIdx, 4, "masuk fase RESULT");
assert(MRL.state.result && MRL.state.result.win === true, "hasil victory tercatat");
assert(MRL.state.result.mvp && MRL.state.result.legendary && MRL.state.result.hero, "tiga gelar terisi");
step(160); // 32 dtk game > Result 25 dtk
assert.strictEqual(MRL.state.phaseIdx, 0, "raid berikutnya mulai otomatis");
assert.strictEqual(MRL.state.level, 2, "boss naik level setelah menang");

console.log("OK — semua uji logika MONSTER RAID LIVE lulus");
console.log("fase akhir:", MRL.state.phaseIdx, "| level boss:", MRL.state.level,
  "| event diproses raid ini:", MRL.state.stats.processed);
