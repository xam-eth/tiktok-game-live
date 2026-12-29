// Stress test + simulasi balancing MONSTER RAID LIVE (headless, deterministik).
//
// Menjalankan script asli dari index.html di VM dengan stub DOM, mode balance
// asli (speed 1x, skala damage 1x, simulator internal OFF). Event penonton
// dibangkitkan harness dengan model laju eksplisit di bawah — ini ASUMSI,
// bukan data LIVE asli; ganti setelah ada capture/sesi LIVE sungguhan.
//
// Model penonton (per detik, V = penonton konkuren):
//   Like    : 0,10 x V like/dtk (rata-rata 6 like/menit/penonton)
//   Command : 25% penonton aktif mengetik, 1 command / 12 dtk / orang
//             => 0,0208 x V command/dtk, campuran FIRE 45/ICE 20/HEAL 15/
//             SHIELD 10 (sisa 10% chat biasa, tidak jadi command)
//   Gift    : event gift per raid ~ V/20 (10 penonton: 0,5; 1000: 50),
//             tier 75/20/5, tier-1 20% berupa combo repeat 5-20
//   Follow  : 0,05 x V per raid; Share: 0,025 x V per raid
//   Ultimate: bila crystal penuh, seseorang mengetik ULTIMATE dalam ~1 dtk
//
// Pakai: node tests/stress-balance.js [--raids=24] [--seed=12345]
//        node tests/stress-balance.js --stress
const fs = require("fs"), vm = require("vm");
const html = fs.readFileSync(process.env.MRL_HTML || __dirname + "/../index.html", "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poisson(rng, lambda) { // Knuth, cukup untuk lambda kecil per frame
  if (lambda > 30) return Math.round(lambda + Math.sqrt(lambda) * (rng() * 2 - 1));
  const L = Math.exp(-lambda); let k = 0, p = 1;
  do { k++; p *= rng(); } while (p > L);
  return k - 1;
}

function makeGame(seed) {
  const els = {};
  let frameCb = null;
  const ctxStub = new Proxy({}, {
    get: (t, k) => (k === "createLinearGradient" || k === "createRadialGradient")
      ? () => ({ addColorStop() {} }) : (() => {}),
    set: () => true,
  });
  const makeEl = () => ({
    style: {}, dataset: {}, value: "9", textContent: "", innerHTML: "",
    classList: { toggle() {}, add() {} }, getContext: () => ctxStub,
  });
  const sandbox = {
    console, setTimeout: () => 0, clearTimeout() {},
    performance: { now: () => 0 },
    requestAnimationFrame: cb => { frameCb = cb; },
    addEventListener() {},
    document: {
      getElementById: id => (els[id] = els[id] || makeEl()),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
    },
    __rng: mulberry32(seed),
  };
  els.mapT1 = Object.assign(makeEl(), { value: "9" });
  els.mapT2 = Object.assign(makeEl(), { value: "99" });
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext("Math.random = __rng;", sandbox); // RNG game deterministik
  vm.runInContext(script, sandbox);
  // Mode balance asli: speed 1x, damage 1x, simulator internal OFF.
  els.selSpeed.onchange({ target: { value: "1" } });
  els.selDmg.onchange({ target: { value: "1" } });
  els.btnSim.onclick({ target: els.btnSim });
  let ts = 0;
  return {
    MRL: sandbox.MRL, els,
    step() { ts += 50; const cb = frameCb; frameCb = null; cb(ts); }, // 50ms game/frame
  };
}

const CMD_MIX = [["FIRE", .45], ["ICE", .65], ["HEAL", .80], ["SHIELD", .90]]; // sisa chat biasa
function simulateRaid(viewers, seed, rateScale = 1) {
  const { MRL, step } = makeGame(seed);
  const rng = mulberry32(seed + 999983);
  const commanders = Math.max(3, Math.round(viewers * 0.25));
  const gifters = Math.max(2, Math.round(viewers * 0.05));
  const rates = {
    like: 0.10 * viewers * rateScale,
    cmd: viewers * 0.25 / 12 * rateScale,
    gift: (viewers / 20) / 215 * rateScale,
    follow: viewers * 0.05 / 215 * rateScale,
    share: viewers * 0.025 / 215 * rateScale,
  };
  const dt = 0.05;
  let ults = 0, prevCrystal = 0, prevPhase = 0, defeatPhase = null, endTime = null;
  for (let frame = 0; frame < 20000; frame++) {
    const S = MRL.state;
    if (S.phaseIdx === 4) { endTime = S.time; break; }
    prevPhase = S.phaseIdx; prevCrystal = S.crystal;
    // bangkitkan event penonton frame ini
    const likes = poisson(rng, rates.like * dt);
    if (likes > 0) MRL.enqueueEvent({ type: "LIKE", user: "liker" + Math.floor(rng() * viewers), count: likes });
    const nCmd = poisson(rng, rates.cmd * dt);
    for (let i = 0; i < nCmd; i++) {
      const r = rng(), hit = CMD_MIX.find(([, p]) => r < p);
      if (hit) MRL.enqueueEvent({ type: "COMMAND", user: "cmd" + Math.floor(rng() * commanders), cmd: hit[0] });
    }
    if (S.crystal >= S.crystalMax && rng() < dt * 1.0)
      MRL.enqueueEvent({ type: "COMMAND", user: "cmd" + Math.floor(rng() * commanders), cmd: "ULTIMATE" });
    const nGift = poisson(rng, rates.gift * dt);
    for (let i = 0; i < nGift; i++) {
      const r = rng(), tier = r < 0.75 ? 1 : r < 0.95 ? 2 : 3;
      const repeat = tier === 1 && rng() < 0.2 ? 5 + Math.floor(rng() * 16) : 1;
      MRL.enqueueEvent({ type: "GIFT", user: "gift" + Math.floor(rng() * gifters), tier, repeat });
    }
    for (let i = 0, n = poisson(rng, rates.follow * dt); i < n; i++)
      MRL.enqueueEvent({ type: "FOLLOW", user: "baru" + Math.floor(rng() * 1e9) });
    for (let i = 0, n = poisson(rng, rates.share * dt); i < n; i++)
      MRL.enqueueEvent({ type: "SHARE", user: "cmd" + Math.floor(rng() * commanders) });
    step();
    if (prevCrystal >= MRL.state.crystalMax && MRL.state.crystal < MRL.state.crystalMax) ults++;
    if (MRL.state.phaseIdx === 4 && endTime === null) {
      endTime = MRL.state.time;
      if (!MRL.state.result.win && MRL.state.villageHp <= 0) defeatPhase = prevPhase;
      break;
    }
  }
  const S = MRL.state;
  let giftDmg = 0, freeDmg = 0;
  for (const u of S.users.values()) { giftDmg += u.gift; freeDmg += u.free; }
  return {
    win: !!(S.result && S.result.win), endTime: endTime ?? S.time,
    bossHpPct: S.bossHp / S.bossMaxHp * 100, bossMaxHp: S.bossMaxHp,
    villageHp: S.villageHp, damage: S.stats.damage, giftDmg, freeDmg,
    ults, defeatPhase, likes: S.stats.likes, comments: S.stats.comments,
    gifts: S.stats.gifts, dropped: S.stats.dropped,
  };
}

function balanceReport(raids, seed, rateScale = 1, label = "") {
  console.log(`\n=== BALANCING ${label} (${raids} raid/skenario, seed ${seed}, laju x${rateScale}) ===`);
  console.log("penonton | win% | akhir raid (dtk) | sisa HP boss% | HP desa% | HP maks boss | damage total | gift% | ult/raid | desa jatuh sblm final");
  const out = {};
  [10, 30, 100, 300, 1000].forEach((v, si) => {
    const rs = [];
    for (let i = 0; i < raids; i++) rs.push(simulateRaid(v, seed + si * 100000 + i * 7919, rateScale));
    const avg = k => rs.reduce((a, r) => a + r[k], 0) / rs.length;
    const winPct = rs.filter(r => r.win).length / raids * 100;
    const giftPct = rs.reduce((a, r) => a + r.giftDmg, 0) /
      Math.max(1, rs.reduce((a, r) => a + r.giftDmg + r.freeDmg, 0)) * 100;
    const earlyFall = rs.filter(r => r.defeatPhase !== null && r.defeatPhase < 3).length / raids * 100;
    out[v] = { winPct, endTime: avg("endTime"), bossHpPct: avg("bossHpPct"), villageHp: avg("villageHp"),
      bossMaxHp: avg("bossMaxHp"), damage: avg("damage"), giftPct, ults: avg("ults"), earlyFall };
    console.log(`${String(v).padStart(8)} | ${winPct.toFixed(0).padStart(3)}% | ${avg("endTime").toFixed(0).padStart(16)} | ` +
      `${avg("bossHpPct").toFixed(1).padStart(13)} | ${avg("villageHp").toFixed(0).padStart(8)} | ${Math.round(avg("bossMaxHp")).toLocaleString("id-ID").padStart(12)} | ` +
      `${Math.round(avg("damage")).toLocaleString("id-ID").padStart(12)} | ${giftPct.toFixed(1).padStart(5)} | ${avg("ults").toFixed(1).padStart(8)} | ${earlyFall.toFixed(0)}%`);
  });
  return out;
}

function stressReport() {
  console.log("\n=== STRESS PERFORMA ===");
  const { MRL, step } = makeGame(424242);
  // masuk Battle dulu
  for (let i = 0; i < 500; i++) step();
  const N = 200000;
  const droppedAtEnqueueStart = MRL.state.stats.dropped;
  let t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const r = i % 10;
    if (r < 5) MRL.enqueueEvent({ type: "COMMAND", user: "u" + (i % 5000), cmd: ["FIRE", "ICE", "HEAL", "SHIELD"][i % 4] });
    else if (r < 7) MRL.enqueueEvent({ type: "COMMAND", user: "spammer", cmd: "FIRE" }); // spam user sama
    else if (r === 7) MRL.enqueueEvent({ type: "GIFT", user: "g" + (i % 500), tier: 1 + (i % 3), repeat: i % 97 === 0 ? 10000 : 1 });
    else if (r === 8) MRL.enqueueEvent({ type: "FOLLOW", user: "f" + i });
    else MRL.enqueueEvent({ type: "LIKE", user: "l" + (i % 1000), count: 100 });
  }
  const enqueueMs = Date.now() - t0;
  const frames = 600; // 30 dtk game
  // Statistik reset tiap raid baru (boss bisa mati berkali-kali di bawah
  // banjir), jadi akumulasikan delta per frame.
  let processed = 0, dropped = MRL.state.stats.dropped - droppedAtEnqueueStart;
  let prevP = MRL.state.stats.processed, prevD = MRL.state.stats.dropped;
  t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    step();
    const p = MRL.state.stats.processed, d = MRL.state.stats.dropped;
    processed += p >= prevP ? p - prevP : p;
    dropped += d >= prevD ? d - prevD : d;
    prevP = p; prevD = d;
  }
  const drainMs = Date.now() - t0;
  console.log(`enqueue ${N} event: ${enqueueMs} ms`);
  console.log(`${frames} frame di bawah banjir: ${drainMs} ms (${(drainMs / frames).toFixed(2)} ms/frame headless, budget 16,7 ms)`);
  console.log(`event terproses: ${processed} (${(processed / frames).toFixed(0)}/frame), dropped: ${dropped}`);
  console.log(`sisa antrean: ${MRL.debug ? MRL.debug().queue : "tidak diketahui"} event (cap antrean membuang sisanya, terhitung dropped)`);
  if (MRL.debug) console.log("debug:", JSON.stringify(MRL.debug()));
  // Sustained: antrean terus diisi 200 event/frame selama 600 frame
  // (12.000 event/dtk game) — budget proses selalu jenuh.
  const g2 = makeGame(777);
  for (let i = 0; i < 500; i++) g2.step();
  let uid = 0;
  t0 = Date.now();
  for (let f = 0; f < 600; f++) {
    for (let i = 0; i < 200; i++, uid++) {
      const r = uid % 10;
      if (r < 5) g2.MRL.enqueueEvent({ type: "COMMAND", user: "s" + (uid % 8000), cmd: ["FIRE", "ICE", "HEAL", "SHIELD"][uid % 4] });
      else if (r < 7) g2.MRL.enqueueEvent({ type: "GIFT", user: "g" + (uid % 800), tier: 1 + (uid % 3), repeat: 1 });
      else if (r === 7) g2.MRL.enqueueEvent({ type: "FOLLOW", user: "f" + uid });
      else if (r === 8) g2.MRL.enqueueEvent({ type: "SHARE", user: "s" + (uid % 8000) });
      else g2.MRL.enqueueEvent({ type: "LIKE", user: "l" + (uid % 1000), count: 50 });
    }
    g2.step();
  }
  const susMs = Date.now() - t0;
  console.log(`sustained 200 event/frame x 600 frame: ${susMs} ms (${(susMs / 600).toFixed(2)} ms/frame headless)`);
  if (g2.MRL.debug) console.log("debug sustained:", JSON.stringify(g2.MRL.debug()));
  // like kumulatif raksasa lewat normalizer
  t0 = Date.now();
  let total = 0;
  for (let i = 0; i < 50000; i++) { total += 37; MRL.normalizeTikFinity({ event: "like", data: { uniqueId: "x", totalLikeCount: total } }); }
  console.log(`50.000 payload like kumulatif dinormalisasi: ${Date.now() - t0} ms`);
}

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true];
}));
if (args.stress) stressReport();
else {
  balanceReport(Number(args.raids || 24), Number(args.seed || 12345));
  if (args.sensitivity) {
    balanceReport(Number(args.raids || 24), Number(args.seed || 12345), 0.5, "SENSITIVITAS SEPI");
    balanceReport(Number(args.raids || 24), Number(args.seed || 12345), 2, "SENSITIVITAS RAMAI");
  }
}
