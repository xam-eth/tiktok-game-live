/* Uji logika raid versi Three.js — node tests/logic.test.js */
const assert = require("assert");
const { CFG, createRaid } = require("../js/raid.js");
let n = 0;
const ok = (cond, msg) => { assert(cond, msg); n++; console.log("  ok -", msg); };
const run = (R, sec) => { for (let t = 0; t < sec; t += 0.05) R.tick(0.05); };

// Fase maju + HP adaptif dalam rentang
let R = createRaid({ simOn: true, speed: 1, dmgScale: 1 });
run(R, 21);
ok(R.state.phaseIdx === 1, "fase maju Summoning -> Battle");
ok(R.state.bossMaxHp >= 700 && R.state.bossMaxHp <= 160000, "HP adaptif 700-160.000 (" + R.state.bossMaxHp + ")");
ok(R.state.crystalMax >= 1000 && R.state.crystalMax <= 6000, "crystal adaptif 1.000-6.000");

// Cap gift 2,5% termasuk Final Assault
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.state.phaseIdx = 3; R.state.bossMaxHp = 100000; R.state.bossHp = 100000;
R.enqueueEvent({ type: "GIFT", user: "sultan", tier: 3, repeat: 100 });
R.tick(0.05);
ok(100000 - R.state.bossHp <= 2500, "gift raksasa dibatasi cap 2,5% di Final (" + (100000 - R.state.bossHp) + ")");

// Cooldown command anti-spam
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.state.phaseIdx = 1;
for (let i = 0; i < 10; i++) R.enqueueEvent({ type: "COMMAND", user: "spam", cmd: "FIRE" });
R.tick(0.05);
ok(R.state.stats.comments === 1 && R.state.stats.dropped >= 9, "spam FIRE dihitung sekali (cooldown 3dtk)");

// Vote mayoritas unik
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.state.phaseIdx = 1; R.state.bossMaxHp = 50000; R.state.bossHp = 50000;
["a","b","c","d"].forEach(u => R.enqueueEvent({ type: "COMMAND", user: u, cmd: "FIRE" }));
run(R, 16);
ok(R.state.stats.damage > 4 * 30, "vote FIRE memberi bonus komunitas (" + R.state.stats.damage + ")");

// Follow merekrut Guardian
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.enqueueEvent({ type: "FOLLOW", user: "baru" }); R.tick(0.05);
ok(R.state.guardians === 1, "follow merekrut Guardian");

// Heal anti-jenuh
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.state.phaseIdx = 1; R.state.villageHp = 50;
R.enqueueEvent({ type: "COMMAND", user: "h1", cmd: "HEAL" });
R.enqueueEvent({ type: "COMMAND", user: "h2", cmd: "HEAL" });
R.tick(0.05);
ok(Math.abs(R.state.villageHp - 53.1) < 0.01, "heal penuh +3 lalu kecil +0,1 (" + R.state.villageHp + ")");

// Ultimate cap 5% + crystal reset
R = createRaid({ simOn: false, speed: 1, dmgScale: 10 });
R.state.phaseIdx = 1; R.state.bossMaxHp = 10000; R.state.bossHp = 10000;
R.state.crystal = R.state.crystalMax;
R.enqueueEvent({ type: "COMMAND", user: "u", cmd: "ULTIMATE" }); R.tick(0.05);
ok(R.state.crystal === 0 && 10000 - R.state.bossHp <= 5000, "Ultimate cap 5% HP maks + crystal reset");

// Victory -> result + gelar + raid berikutnya
R = createRaid({ simOn: false, speed: 1, dmgScale: 10 });
R.state.phaseIdx = 1; R.state.bossMaxHp = 1000; R.state.bossHp = 100;
R.enqueueEvent({ type: "GIFT", user: "sultan", tier: 3, repeat: 1 }); R.tick(0.05);
// cap 2,5% = 25 dmg, belum mati; paksa lewat command berulang beda user
for (let i = 0; i < 5 && R.state.phaseIdx !== 4; i++) {
  R.enqueueEvent({ type: "COMMAND", user: "f" + i, cmd: "FIRE" }); R.tick(0.05);
}
ok(R.state.phaseIdx === 4 && R.state.result.win, "boss mati -> RESULT victory");
ok(!!R.state.result.mvp, "gelar MVP terisi");
run(R, 26);
ok(R.state.phaseIdx === 0 && R.state.level === 2, "raid berikutnya otomatis, boss Lv2");

// Desa jatuh -> defeat
R = createRaid({ simOn: false, speed: 1, dmgScale: 1 });
R.state.phaseIdx = 1; R.state.villageHp = 0.5; R.state.bossAtkTimer = 0.01;
run(R, 1);
ok(R.state.phaseIdx === 4 && !R.state.result.win, "desa jatuh -> defeat");

// Normalizer TikFinity (UNVERIFIED) + delta like kumulatif
R = createRaid({ simOn: false });
ok(R.normalizeTikFinity({ event: "chat", data: { uniqueId: "x", comment: "fire" } }).cmd === "FIRE", "normalizer chat FIRE");
ok(R.normalizeTikFinity({ event: "chat", data: { comment: "halo" } }) === null, "chat biasa diabaikan");
const g = R.normalizeTikFinity({ event: "gift", data: { uniqueId: "s", diamondCount: 500, repeatCount: 3 } });
ok(g.tier === 3 && g.repeat === 3, "normalizer gift tier dari nilai");
R.normalizeTikFinity({ event: "like", data: { totalLikeCount: 1000 } });
const like = R.normalizeTikFinity({ event: "like", data: { totalLikeCount: 1250 } });
ok(like.count === 250, "delta like kumulatif anti hitung ganda");
ok(R.normalizeTikFinity("bukan json") === null, "payload rusak aman");

// Adapter EulerStream (tanpa Desktop): bundle -> event internal yang sama
R = createRaid({ simOn: false });
const bundle = { messages: [
  { type: "workerInfo", data: {} },
  { type: "WebcastChatMessage", data: { user: { uniqueId: "a" }, comment: "ICE" } },
  { type: "WebcastChatMessage", data: { user: { uniqueId: "b" }, comment: "halo kak" } },
  { type: "WebcastGiftMessage", data: { user: { uniqueId: "s" }, repeatCount: 3, repeatEnd: true, giftDetails: { diamondCount: 500 } } },
  { type: "WebcastGiftMessage", data: { user: { uniqueId: "s" }, repeatCount: 2, repeatEnd: false, giftDetails: { diamondCount: 500 } } },
  { type: "WebcastLikeMessage", data: { user: { uniqueId: "c" }, likeCount: 15, totalLikeCount: 1000 } },
  { type: "WebcastSocialMessage", data: { user: { uniqueId: "d" }, displayType: "follow" } },
  { type: "WebcastSocialMessage", data: { user: { uniqueId: "e" }, displayType: "share" } },
  { type: "WebcastMemberMessage", data: { user: { uniqueId: "f" } } },
]};
const evs = R.normalizeEuler(JSON.stringify(bundle));
ok(evs.length === 5, "Euler bundle: 5 event berguna dari 9 (" + evs.length + ")");
ok(evs[0].type === "COMMAND" && evs[0].cmd === "ICE" && evs[0].user === "a", "Euler chat ICE");
ok(evs[1].type === "GIFT" && evs[1].tier === 3 && evs[1].repeat === 3, "Euler gift tier dari diamondCount, streak belum selesai dibuang");
ok(evs[2].type === "LIKE" && evs[2].count === 15, "Euler like pakai likeCount delta");
ok(evs[3].type === "FOLLOW" && evs[4].type === "SHARE", "Euler social follow/share");
ok(R.normalizeEuler("bukan json").length === 0, "Euler payload rusak aman");
ok(R.normalizeEuler({ messages: [] }).length === 0, "Euler bundle kosong aman");

// Siklus penuh simulator demo menang/bergerak tanpa error
R = createRaid({ simOn: true, speed: 4, dmgScale: 10 });
run(R, 120);
ok(R.state.stats.processed > 100, "simulator demo memproses event (" + R.state.stats.processed + ")");

console.log("OK — " + n + " uji logika MONSTER RAID LIVE Three.js lulus");
