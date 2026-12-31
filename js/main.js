/* MONSTER RAID LIVE — Three.js WebGL.
   Teknik dari referensi video yang diterapkan nyata:
   - dunia 3D WebGL (bukan sprite tempelan), model Blender yang sama dgn versi Godot
   - tekstur prosedural canvas ditempel ke permukaan (batu plaza, atap, tanah, backdrop)
   - InstancedMesh: Guardian (per submesh), bintang, lentera, pohon jauh, partikel
   - THREE.LOD untuk pohon/siluet jauh + anggaran piksel/bayangan (?q=low)
   - lapisan backdrop parallax (gunung jauh vs arena) untuk rasa kedalaman
   Payload TikFinity UNVERIFIED. Gift = momen, bukan kemenangan instan. */
import * as THREE from "three";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

const Q = new URLSearchParams(location.search);
const LIVE = Q.get("live") === "1";
const LOWQ = Q.get("q") === "low";
const $ = id => document.getElementById(id);
const fmt = window.MRLRaid.fmt;
const raid = window.MRLRaid.createRaid(LIVE
  ? { simOn: false, speed: 1, dmgScale: 1 }
  : { simOn: true, speed: 4, dmgScale: 10 });
const S = () => raid.state;

/* ---------------- renderer / scene ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas: $("gl"), antialias: !LOWQ });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LOWQ ? 1 : 2));
renderer.shadowMap.enabled = !LOWQ;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07042a);
scene.fog = new THREE.FogExp2(0x0d0a33, 0.011);
const camera = new THREE.PerspectiveCamera(57, 9 / 16, 0.1, 220);
const CAM_BASE = new THREE.Vector3(6.9, 6.7, 18.8);
const CAM_LOOK = new THREE.Vector3(-0.3, 2.2, -1.2);
camera.position.copy(CAM_BASE);
camera.lookAt(CAM_LOOK);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  // Portrait sempit: mundur sedikit supaya dragon + plaza utuh di frame.
  const back = camera.aspect < 0.62 ? 1.22 : camera.aspect < 0.8 ? 1.08 : 1.0;
  camera.position.copy(CAM_BASE).multiplyScalar(back);
  camera.lookAt(CAM_LOOK);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

/* ---------------- cahaya malam Astralia ---------------- */
scene.add(new THREE.HemisphereLight(0x4455aa, 0x0a0620, 0.85));
const moonLight = new THREE.DirectionalLight(0x9db8ff, 1.9);
moonLight.position.set(-14, 22, 10);
moonLight.castShadow = !LOWQ;
moonLight.shadow.mapSize.set(LOWQ ? 512 : 2048, LOWQ ? 512 : 2048);
moonLight.shadow.camera.left = -16; moonLight.shadow.camera.right = 16;
moonLight.shadow.camera.top = 16; moonLight.shadow.camera.bottom = -16;
moonLight.shadow.bias = -0.0004;
scene.add(moonLight);
const rim = new THREE.DirectionalLight(0x8b5cf6, 1.6);
rim.position.set(-10, 8, -18); scene.add(rim);
for (const lx of [-6.5, 6.5]) {
  const lamp = new THREE.PointLight(0xff9422, 30, 13, 1.8);
  lamp.position.set(lx, 2.0, 3.4); scene.add(lamp);
}
const crystalLight = new THREE.PointLight(0x59d8ff, 42, 12, 1.7);
crystalLight.position.set(0, 2.2, 4.6); scene.add(crystalLight);
const rageLight = new THREE.PointLight(0xff4030, 0, 16, 1.6);
rageLight.position.set(0, 3.0, 1.6); scene.add(rageLight);

/* ---------------- tekstur prosedural (canvas -> permukaan) ---------------- */
function canvasTexture(draw, size = 256, repeat = 4) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const noiseOn = (g, s, base, flecks) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = flecks[i % flecks.length];
    g.globalAlpha = 0.12 + Math.random() * 0.3;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  g.globalAlpha = 1;
};
const TEX = {
  stone: canvasTexture((g, s) => { noiseOn(g, s, "#8d93b8", ["#6d7396", "#aab0d4", "#565d85"]);
    g.strokeStyle = "rgba(30,32,70,.55)"; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * s / 4, 0); g.lineTo(i * s / 4, s); g.stroke();
      g.beginPath(); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke(); } }),
  roof: canvasTexture((g, s) => { noiseOn(g, s, "#a8a8b8", ["#8a8a9c", "#c2c2d2"]);
    g.fillStyle = "rgba(20,16,50,.35)";
    for (let y = 0; y < 8; y++) g.fillRect(0, y * s / 8, s, 4); }, 256, 3),
  ground: canvasTexture((g, s) => noiseOn(g, s, "#4a4a72", ["#36365c", "#5d5d8c", "#2c2c4c"]), 256, 10),
  rock: canvasTexture((g, s) => noiseOn(g, s, "#7c7ca0", ["#5c5c80", "#9a9ac0", "#46466a"]), 256, 3),
};
function applyTextures(root) {
  const byMat = { stone: TEX.stone, stone_dark: TEX.stone, cobble_a: TEX.stone, cobble_b: TEX.stone,
    roof_red: TEX.roof, roof_teal: TEX.roof, ground: TEX.ground, grass: TEX.ground,
    rock: TEX.rock, mountain: TEX.rock, wall_cream: TEX.rock };
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = !LOWQ; o.receiveShadow = !LOWQ;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m && byMat[m.name] && !m.map) { m.map = byMat[m.name]; m.needsUpdate = true; }
    }
  });
}

/* Backdrop parallax: siluet gunung bertekstur gradien di kedalaman berbeda. */
function backdropLayer(z, y, color, seed) {
  const tex = canvasTexture((g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, color);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, s);
    let rng = seed;
    const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
    for (let x = 0; x <= s; x += s / 14) g.lineTo(x, s * (0.35 + rnd() * 0.45));
    g.lineTo(s, s); g.closePath(); g.fill();
  }, 512, 1);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 42),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  m.position.set(0, y, z); scene.add(m); return m;
}
const bgFar = backdropLayer(-72, 12, "#1b1450", 12345);
const bgNear = backdropLayer(-52, 8, "#120c3c", 98765);

/* Bintang: satu InstancedMesh. */
{
  const starGeo = new THREE.SphereGeometry(0.09, 6, 5);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false });
  const stars = new THREE.InstancedMesh(starGeo, starMat, LOWQ ? 140 : 320);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  let rng = 29; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < stars.count; i++) {
    v.set((rnd() - 0.5) * 130, 12 + rnd() * 46, -38 - rnd() * 34);
    const s = 0.5 + rnd() * 1.6; sc.set(s, s, s);
    m4.compose(v, q, sc); stars.setMatrixAt(i, m4);
  }
  scene.add(stars);
  // Bulan sabit: bola terang + penutup gelap bergeser.
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xffe9b8, fog: false }));
  moon.position.set(-17, 17.5, -46); scene.add(moon);
  const cut = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0x07042a, fog: false }));
  cut.position.set(-15.9, 18.3, -45.2); scene.add(cut);
}

/* Pohon pinus jauh: InstancedMesh + LOD (detail dekat, kerucut polos jauh). */
{
  const trunkG = new THREE.CylinderGeometry(0.14, 0.2, 1.1, 6);
  const coneG = new THREE.ConeGeometry(1.05, 3.1, 8);
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
  const pineM = new THREE.MeshStandardMaterial({ color: 0x0e3a34, roughness: 0.95 });
  const N = LOWQ ? 26 : 54;
  const trunks = new THREE.InstancedMesh(trunkG, trunkM, N);
  const cones = new THREE.InstancedMesh(coneG, pineM, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let rng = 777; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const ang = Math.PI * (0.65 + rnd() * 1.5); // busur belakang arena
    const rad = 19 + rnd() * 17;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad - 6;
    const s = 0.9 + rnd() * 1.5;
    e.set(0, rnd() * 6.28, 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(x, 0.55 * s, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, (1.1 + 1.55) * s, z), q, new THREE.Vector3(s, s, s));
    cones.setMatrixAt(i, m4);
  }
  scene.add(trunks, cones);
  // Contoh LOD eksplisit: menara jaga jauh bertukar detail menurut jarak kamera.
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 7, 10),
    new THREE.MeshStandardMaterial({ map: TEX.stone, color: 0x8f96c4, roughness: 0.9 }));
  tower.position.y = 3.5; hi.add(tower);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.6, 10),
    new THREE.MeshStandardMaterial({ map: TEX.roof, color: 0x2e7f8f, roughness: 0.85 }));
  cap.position.y = 8.3; hi.add(cap);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0),
    new THREE.MeshBasicMaterial({ color: 0xffc46b }));
  win.position.set(0, 5.6, 1.45); hi.add(win);
  const lo = new THREE.Mesh(new THREE.ConeGeometry(2.1, 9.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a2a55, roughness: 1 }));
  lo.position.y = 4.75;
  lod.addLevel(hi, 0); lod.addLevel(lo, 55);
  lod.position.set(15.5, 0, -19); scene.add(lod);
}

/* Lentera amber instanced di sekeliling plaza. */
const lanterns = (() => {
  const geo = new THREE.SphereGeometry(0.16, 10, 8);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
  const inst = new THREE.InstancedMesh(geo, mat, 16);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    m4.makeTranslation(Math.cos(a) * 8.6, 1.5 + (i % 2) * 0.35, Math.sin(a) * 8.6 + 1.2);
    inst.setMatrixAt(i, m4);
  }
  scene.add(inst); return inst;
})();

/* Kunang-kunang: Points bertekstur sprite radial. */
const fireflies = (() => {
  const N = LOWQ ? 50 : 130;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = 0.4 + Math.random() * 4.5;
    pos[i * 3 + 2] = -6 + Math.random() * 16;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const tex = canvasTexture((g, s) => {
    const grad = g.createRadialGradient(s/2, s/2, 0, s/2, s/2, s/2);
    grad.addColorStop(0, "rgba(255,210,120,1)"); grad.addColorStop(1, "rgba(255,180,60,0)");
    g.fillStyle = grad; g.fillRect(0, 0, s, s);
  }, 64, 1);
  const mat = new THREE.PointsMaterial({ size: 0.32, map: tex, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffcf87 });
  const pts = new THREE.Points(geo, mat); scene.add(pts); return pts;
})();

/* ---------------- muat model Blender (base64 .glb) ---------------- */
const loader = new GLTFLoader();
const b64ToBuffer = b64 => {
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
};
const loadModel = name => new Promise((res, rej) =>
  loader.parse(b64ToBuffer(window.MRL_MODELS[name]), "", g => res(g.scene), rej));

let dragon, dragonParts = {}, dragonMats = [], crystalNode, arenaGroup;
let guardianInst = [], guardianSlots = [], minionNodes = [];
const ROBE_COLORS = [0x2a3f9e, 0x0f6f7a, 0x5b2a9e, 0x9e2a3a, 0x1f7a4d];
const GUARDIAN_MAX = 24;

function buildGuardians(template) {
  template.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
  template.traverse(o => {
    if (!o.isMesh) return;
    const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const mat = o.material.clone();
    const inst = new THREE.InstancedMesh(o.geometry, mat, GUARDIAN_MAX);
    inst.castShadow = !LOWQ; inst.receiveShadow = !LOWQ;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const isRobe = ["Robe", "Hood", "ArmMesh", "ArmMesh.001"].includes(o.name);
    if (isRobe) {
      mat.color.set(0xffffff);
      for (let i = 0; i < GUARDIAN_MAX; i++)
        inst.setColorAt(i, new THREE.Color(ROBE_COLORS[i % ROBE_COLORS.length]));
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
    scene.add(inst);
    guardianInst.push({ inst, local });
  });
  for (let i = 0; i < GUARDIAN_MAX; i++) {
    const side = i % 2 === 0 ? -1 : 1, slot = Math.floor(i / 2);
    const col = slot % 4, row = Math.floor(slot / 4);
    const gx = side * (1.70 + col * 0.98 + row * 0.40);
    const gz = 6.65 - col * 0.58 + row * 0.92;
    guardianSlots.push({ x: gx, z: gz,
      rotY: Math.atan2(-gx, -1.5 - gz) + side * 0.22,
      scale: 0.64 + 0.05 * (i % 4), phase: i * 0.7 });
  }
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function syncGuardians(t) {
  const shown = Math.min(GUARDIAN_MAX, S().guardians);
  for (const { inst, local } of guardianInst) {
    inst.count = shown;
    for (let i = 0; i < shown; i++) {
      const g = guardianSlots[i];
      const bob = Math.abs(Math.sin(t * 2.2 + g.phase)) * 0.045; // kaki tetap berpijak
      _e.set(0, g.rotY + Math.sin(t * 0.9 + g.phase) * 0.05, 0); _q.setFromEuler(_e);
      _m4.compose(new THREE.Vector3(g.x, bob, g.z), _q,
        new THREE.Vector3(g.scale, g.scale, g.scale));
      inst.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(_m4, local));
    }
    inst.instanceMatrix.needsUpdate = true;
  }
}

async function buildWorld() {
  const [arena, dragonScene, guardian, minion] = await Promise.all(
    ["arena", "dragon", "guardian", "minion"].map(loadModel));
  arenaGroup = arena; applyTextures(arena); scene.add(arena);
  crystalNode = arena.getObjectByName("AncientCrystal");

  dragon = dragonScene; applyTextures(dragon);
  dragon.position.set(0, 0, -1.5); dragon.rotation.y = THREE.MathUtils.degToRad(-14);
  scene.add(dragon);
  for (const p of ["Body", "Head", "WingL", "WingR", "ArmL", "ArmR", "Tail", "CrystalCore"]) {
    const node = dragon.getObjectByName(p);
    if (node) dragonParts[p] = { node, baseRot: node.rotation.clone(), basePos: node.position.clone() };
  }
  dragon.traverse(o => {
    if (o.isMesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (!dragonMats.includes(m)) {
        m.userData.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0);
        m.userData.baseEmissiveIntensity = m.emissiveIntensity != null ? m.emissiveIntensity : 1;
        dragonMats.push(m);
      }
    }
  });
  buildGuardians(guardian);
  const minionPos = [[-5.2, 0.6], [-4.1, 2.2], [4.3, 2.0], [5.4, 0.4]];
  for (let i = 0; i < 4; i++) {
    const m = i === 0 ? minion : minion.clone(true);
    applyTextures(m);
    m.position.set(minionPos[i][0], 0, minionPos[i][1]);
    m.rotation.y = 0.3 * (i - 1); m.visible = false;
    scene.add(m); minionNodes.push(m);
  }
}

/* Rune summoning + kubah shield + bayangan kontak eksplisit. */
const runeRing = new THREE.Mesh(
  new THREE.TorusGeometry(3.22, 0.07, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.9 }));
runeRing.rotation.x = Math.PI / 2; runeRing.position.set(0, 0.1, -0.9);
scene.add(runeRing);
const shieldDome = new THREE.Mesh(
  new THREE.SphereGeometry(4.6, 28, 18),
  new THREE.MeshBasicMaterial({ color: 0x73ccff, transparent: true, opacity: 0.13,
    side: THREE.DoubleSide, depthWrite: false }));
shieldDome.scale.y = 0.62; shieldDome.position.set(0, 0.2, 4.6); shieldDome.visible = false;
scene.add(shieldDome);
const contactShadow = new THREE.Mesh(
  new THREE.CircleGeometry(3.1, 36),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
contactShadow.rotation.x = -Math.PI / 2; contactShadow.position.set(0, 0.03, -1.1);
contactShadow.scale.set(1, 0.72, 1); scene.add(contactShadow);

/* Proyektil + partikel ledakan (pool sederhana, bertekstur sprite). */
const projectiles = [], bursts = [];
const spriteTex = canvasTexture((g, s) => {
  const grad = g.createRadialGradient(s/2, s/2, 0, s/2, s/2, s/2);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.4, "rgba(255,255,255,.7)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
}, 64, 1);
function spawnProjectile(from, to, color, big) {
  if (projectiles.length > 90) return;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex, color,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(big ? 1.5 : 0.8);
  sp.position.copy(from); scene.add(sp);
  projectiles.push({ sp, from: from.clone(), to: to.clone(), t: 0, dur: big ? 0.55 : 0.7 });
}
function spawnBurst(at, color, n = 22) {
  if (bursts.length > 24) return;
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    pos.set([at.x, at.y, at.z], i * 3);
    vel.push(new THREE.Vector3((Math.random()-0.5)*5, Math.random()*4.5, (Math.random()-0.5)*5));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, map: spriteTex,
    color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts); bursts.push({ pts, vel, t: 0, life: 0.9 });
}
const dragonChest = () => new THREE.Vector3(0, 3.1, -1.2);
const crystalPos = () => new THREE.Vector3(0, 1.7, 4.6);

/* ---------------- audio WebAudio (musik fase + SFX, anti-spam) ---------------- */
const AudioSys = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  buffers: {}, musicSrc: {}, currentTrack: null, muted: false, started: false,
  lastPlay: {}, activeSame: {},
  async start() {
    if (this.started) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    this.started = true;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.5;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9;
    this.sfxGain.connect(this.master);
    const decode = async b64 => this.ctx.decodeAudioData(b64ToBuffer(b64));
    for (const [k, v] of Object.entries(window.MRL_AUDIO.music))
      this.buffers["music_" + k] = await decode(v);
    for (const [k, v] of Object.entries(window.MRL_AUDIO.sfx))
      this.buffers[k] = await decode(v);
    this.setTrack(this.trackForPhase());
    updateSoundBtn();
  },
  trackForPhase() {
    const p = S().phaseIdx;
    return p === 0 || p === 4 ? "summoning" : p === 1 ? "battle" : "rage";
  },
  setTrack(name) {
    if (!this.ctx || this.currentTrack === name || !this.buffers["music_" + name]) return;
    const now = this.ctx.currentTime;
    for (const [k, src] of Object.entries(this.musicSrc)) {
      src.gain.gain.cancelScheduledValues(now);
      src.gain.gain.setTargetAtTime(0, now, 0.5);
      const s = src; setTimeout(() => { try { s.node.stop(); } catch (e) {} }, 2200);
      delete this.musicSrc[k];
    }
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffers["music_" + name]; node.loop = true;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, 0.6);
    node.connect(gain).connect(this.musicGain); node.start();
    this.musicSrc[name] = { node, gain };
    this.currentTrack = name;
  },
  duck() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(0.16, now, 0.08);
    this.musicGain.gain.setTargetAtTime(0.5, now + 1.4, 0.5);
  },
  sfx(name, vol = 1) {
    if (!this.ctx || !this.buffers[name]) return;
    const nowMs = performance.now();
    const cooldown = name.startsWith("cmd_") ? 140 : 70;
    if (nowMs - (this.lastPlay[name] || 0) < cooldown) return;
    if ((this.activeSame[name] || 0) >= 2) return;
    this.lastPlay[name] = nowMs; this.activeSame[name] = (this.activeSame[name] || 0) + 1;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g).connect(this.sfxGain);
    src.onended = () => { this.activeSame[name]--; };
    src.start();
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    updateSoundBtn();
  },
};
function updateSoundBtn() {
  $("soundBtn").textContent = !AudioSys.started ? "🔇 suara"
    : AudioSys.muted ? "🔇 mute" : "🔊 suara";
  $("btnSound").textContent = "🔊 Suara: " + (AudioSys.started && !AudioSys.muted ? "ON" : "OFF");
  $("btnSound").classList.toggle("on", AudioSys.started && !AudioSys.muted);
}
$("soundBtn").onclick = async () => {
  if (!AudioSys.started) await AudioSys.start();
  else AudioSys.toggleMute();
};
if (Q.get("sound") === "1") AudioSys.start().catch(() => {});

/* ---------------- HUD ---------------- */
let bannerTimer = null;
function showBanner(main, sub) {
  const b = $("phaseBanner");
  b.innerHTML = main + (sub ? "<small>" + sub + "</small>" : "");
  b.style.opacity = 1;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.style.opacity = 0, 2600);
}
const floats = [];
function spawnFloat(text, color, big, at) {
  if (floats.length > 14 && !big) return;
  const el = document.createElement("div");
  el.className = "float"; el.textContent = text; el.style.color = color;
  el.style.fontSize = (big ? 34 : 22) + "px";
  $("hud").appendChild(el);
  floats.push({ el, at: at || dragonChest(), t: 0 });
}
function updateHud() {
  const s = S();
  $("raidLabel").textContent = "ASTRALIA RAID #" + String(raid.raidNo).padStart(3, "0") +
    " · BOSS LV" + s.level + (LIVE ? " · LIVE" : " · DEMO");
  $("bossFill").style.width = (s.bossHp / s.bossMaxHp * 100) + "%";
  $("bossHpText").textContent = fmt(s.bossHp) + " / " + fmt(s.bossMaxHp);
  $("villageHp").textContent = Math.ceil(s.villageHp) + "%";
  $("guardians").textContent = fmt(s.guardians);
  $("phaseLabel").textContent = window.MRLRaid.CFG.phases[s.phaseIdx][0];
  const sec = Math.max(0, Math.ceil(s.phaseTime));
  $("timer").textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  $("crystalText").textContent = "CRYSTAL ENERGY " + fmt(s.crystal) + " / " + fmt(s.crystalMax) +
    (s.crystal >= s.crystalMax ? " — ULTIMATE READY!" : "");
  $("crystalFill").style.width = (s.crystal / s.crystalMax * 100) + "%";
  $("crystalWrap").classList.toggle("ready", s.crystal >= s.crystalMax);
  const top = [];
  for (const e of s.users.entries()) {
    if (top.length < 5 || e[1].total > top[top.length - 1][1].total) {
      let i = top.length;
      while (i > 0 && top[i - 1][1].total < e[1].total) i--;
      top.splice(i, 0, e); if (top.length > 5) top.pop();
    }
  }
  $("lbList").innerHTML = top.length
    ? top.map(([n, u]) => "<li>@" + n + " · " + fmt(u.total) + "</li>").join("") : "<li>—</li>";
  $("voteInfo").textContent = "🗳️ " +
    Object.entries(s.votes).map(([k, v]) => k[0] + v.size).join(" ") +
    " (" + Math.ceil(s.voteTimer) + "d)";
  $("log").innerHTML = raid.logLines.map(l => "<div>" + l + "</div>").join("");
  const showResult = s.phaseIdx === 4 && s.result;
  $("resultOverlay").style.display = showResult ? "flex" : "none";
  if (showResult) {
    const r = s.result;
    const line = (t, u) => "<p>" + t + ": <b>" + (u ? "@" + u.name : "—") + "</b></p>";
    $("resultCard").innerHTML = "<h1>" + (r.win ? "🏆 VICTORY" : "🌑 DEFEAT") + "</h1>" +
      "<p>ASTRALIA RAID #" + String(raid.raidNo).padStart(3, "0") + " · Boss Lv" + s.level + "</p>" +
      line("👑 MVP Guardian", r.mvp) + line("🎁 Legendary Supporter", r.legendary) +
      line("💚 Community Hero", r.hero) +
      "<p style='opacity:.85'>Raid berikutnya mulai otomatis…</p>";
  }
  $("adminStats").textContent =
    "Mode: " + (LIVE ? "LIVE asli" : "DEMO simulator") + " · Fase: " +
    window.MRLRaid.CFG.phases[s.phaseIdx][0] + "\n" +
    "Raid sesi: " + raid.sessionRaids + " (menang " + raid.sessionWins + ")\n" +
    "Like " + fmt(s.stats.likes) + " · Comment " + fmt(s.stats.comments) +
    " · Gift " + fmt(s.stats.gifts) + " · Follow " + fmt(s.stats.follows) +
    " · Share " + fmt(s.stats.shares) + "\n" +
    "Diproses " + fmt(s.stats.processed) + " · dropped " + fmt(s.stats.dropped) +
    " · antrean " + raid.debug().queue + "\n" +
    "Damage komunitas " + fmt(s.stats.damage) +
    (raid.emergency ? "\n🛑 EMERGENCY STOP AKTIF" : "");
}

/* ---------------- fx dari logika -> visual/audio ---------------- */
const CMD_COLOR = { FIRE: 0xff8500, ICE: 0x90e0ef, HEAL: 0x7bf1a8, SHIELD: 0x73ccff };
function handleFx(fx) {
  for (const f of fx) {
    switch (f.kind) {
      case "banner": showBanner(f.main, f.sub); break;
      case "cmd": {
        AudioSys.sfx("cmd_" + f.cmd.toLowerCase());
        if (f.cmd === "FIRE" || f.cmd === "ICE")
          spawnProjectile(crystalPos(), dragonChest(), CMD_COLOR[f.cmd], false);
        else spawnBurst(crystalPos(), CMD_COLOR[f.cmd], 16);
        break; }
      case "damage":
        spawnFloat(f.icon + " -" + fmt(f.dmg), f.color, f.big,
          dragonChest().add(new THREE.Vector3((Math.random()-0.5)*2.4, 1.1, 0)));
        spawnBurst(dragonChest(), new THREE.Color(f.color).getHex(), f.big ? 30 : 12);
        break;
      case "gift":
        AudioSys.sfx("gift_tier" + f.tier);
        if (f.combo > 1) AudioSys.sfx("gift_combo");
        if (f.tier === 3) AudioSys.duck();
        spawnProjectile(new THREE.Vector3((Math.random()-0.5)*6, 7.5, 6),
          dragonChest(), 0xffc107, f.tier >= 2);
        break;
      case "ultimate":
        AudioSys.sfx("ultimate"); AudioSys.duck();
        spawnProjectile(crystalPos(), dragonChest(), 0xcaf0f8, true);
        spawnBurst(dragonChest(), 0x9be7ff, 46);
        break;
      case "crystal_full": AudioSys.sfx("crystal_full"); spawnBurst(crystalPos(), 0x67e8f9, 30); break;
      case "follow": AudioSys.sfx("follow_join"); spawnBurst(crystalPos(), 0x7bf1a8, 14); break;
      case "share": AudioSys.sfx("share"); break;
      case "vote": AudioSys.sfx("vote_bonus"); break;
      case "boss_attack":
        AudioSys.sfx(f.wave ? "boss_wave" : "boss_attack");
        spawnProjectile(new THREE.Vector3(-0.8, 3.6, -1),
          crystalPos().add(new THREE.Vector3((Math.random()-0.5)*4, -0.6, 1.5)), 0x9d4edd, f.wave);
        spawnFloat("🏘️ -" + f.dmg.toFixed(1) + "%", "#ff8fa3", f.wave, crystalPos());
        break;
      case "wave": break;
      case "minions": AudioSys.sfx("boss_summon_minions"); break;
      case "rage": AudioSys.sfx("boss_rage"); break;
      case "phase": AudioSys.sfx("phase_change"); break;
      case "result":
        AudioSys.sfx(f.win ? "victory" : "defeat");
        if (f.win) for (let i = 0; i < 5; i++)
          spawnBurst(new THREE.Vector3((Math.random()-0.5)*10, 3+Math.random()*4, 0),
            [0xffc107, 0x7bf1a8, 0x90e0ef, 0xff8fa3][i % 4], 30);
        break;
      case "next_raid": AudioSys.sfx("phase_change"); break;
    }
  }
}

/* ---------------- animasi dragon (kaki planted, pivot tanah) ---------------- */
function animateDragon(t, dt) {
  if (!dragon) return;
  const s = S();
  const summon = s.phaseIdx === 0 ? 1 - s.phaseTime / 20 : 1;
  const rage = s.phaseIdx >= 2 || s.thresholds.w20;
  const breathe = 1 + Math.sin(t * 1.7) * 0.012;
  const lunge = s.bossLunge > 0 ? Math.sin((0.45 - s.bossLunge) / 0.45 * Math.PI) : 0;
  dragon.scale.setScalar(1.28 * (0.82 + 0.18 * summon) * breathe);
  dragon.position.set(0, 0, -1.5 + lunge * 1.15);
  dragon.rotation.x = lunge * 0.16;
  const P = dragonParts;
  if (P.WingL) P.WingL.node.rotation.z = P.WingL.baseRot.z + Math.sin(t * (rage ? 2.6 : 1.4)) * (rage ? 0.16 : 0.08);
  if (P.WingR) P.WingR.node.rotation.z = P.WingR.baseRot.z - Math.sin(t * (rage ? 2.6 : 1.4)) * (rage ? 0.16 : 0.08);
  if (P.Head) {
    P.Head.node.rotation.y = P.Head.baseRot.y + Math.sin(t * 0.55) * 0.14;
    P.Head.node.rotation.x = P.Head.baseRot.x + Math.sin(t * 1.7) * 0.03 + lunge * 0.22;
  }
  if (P.Tail) P.Tail.node.rotation.y = P.Tail.baseRot.y + Math.sin(t * 1.1) * 0.12;
  if (P.ArmL) P.ArmL.node.rotation.x = P.ArmL.baseRot.x + Math.sin(t * 1.7) * 0.05 - lunge * 0.5;
  if (P.ArmR) P.ArmR.node.rotation.x = P.ArmR.baseRot.x + Math.cos(t * 1.7) * 0.05 - lunge * 0.5;
  if (P.CrystalCore) {
    const p = 1 + Math.sin(t * 3.2) * 0.14;
    P.CrystalCore.node.scale.setScalar(p);
  }
  const flash = s.hitFlash > 0, frozen = s.time < s.slowUntil;
  for (const m of dragonMats) {
    if (!m.emissive) continue;
    if (flash) { m.emissive.set(0xffffff); m.emissiveIntensity = 0.85; }
    else if (frozen) { m.emissive.set(0x3d9bff); m.emissiveIntensity = 0.35; }
    else if (rage) { m.emissive.copy(m.userData.baseEmissive).lerp(new THREE.Color(0xff2a00), 0.28);
      m.emissiveIntensity = 0.7; }
    else { m.emissive.copy(m.userData.baseEmissive);
      m.emissiveIntensity = m.userData.baseEmissiveIntensity; }
  }
  rageLight.intensity = rage ? 26 + Math.sin(t * 7) * 8 : 0;
  runeRing.visible = s.phaseIdx === 0;
  if (runeRing.visible) {
    runeRing.rotation.z = t * 0.7;
    const rs = 0.6 + summon * 0.55;
    runeRing.scale.set(rs, rs, 1);
    runeRing.material.opacity = 0.35 + summon * 0.6;
  }
  shieldDome.visible = s.time < s.shieldUntil;
  if (shieldDome.visible) shieldDome.material.opacity = 0.10 + Math.sin(t * 4) * 0.04;
  if (crystalNode) {
    const cp = 1 + Math.sin(t * 2.4) * 0.05 +
      (s.crystal >= s.crystalMax ? Math.sin(t * 9) * 0.07 : 0);
    crystalNode.scale.setScalar(cp);
  }
  crystalLight.intensity = 36 + Math.sin(t * 2.4) * 9 +
    (s.crystal >= s.crystalMax ? 30 : 0);
  for (let i = 0; i < minionNodes.length; i++) {
    const m = minionNodes[i];
    m.visible = s.minions > 0 && s.phaseIdx !== 4;
    if (m.visible) m.position.y = Math.abs(Math.sin(t * 3 + i * 1.3)) * 0.12;
  }
}

/* ---------------- admin + keyboard + TikFinity ---------------- */
if (Q.get("admin") === "1") $("admin").style.display = "block";
$("selSpeed").value = String(raid.speed);
$("selDmg").value = String(raid.dmgScale);
$("btnSim").textContent = "Simulator: " + (raid.simOn ? "ON" : "OFF");
$("btnSim").classList.toggle("on", raid.simOn);
$("btnPause").onclick = e => { raid.paused = !raid.paused;
  e.target.textContent = raid.paused ? "▶ Lanjut" : "⏸ Pause"; };
$("btnReset").onclick = () => raid.reset();
$("btnNext").onclick = () => raid.nextRaid();
$("btnEmergency").onclick = e => { raid.emergency = !raid.emergency;
  e.target.classList.toggle("on", raid.emergency); };
$("btnSim").onclick = e => { raid.simOn = !raid.simOn;
  e.target.textContent = "Simulator: " + (raid.simOn ? "ON" : "OFF");
  e.target.classList.toggle("on", raid.simOn); };
$("btnSound").onclick = async () => {
  if (!AudioSys.started) await AudioSys.start(); else AudioSys.toggleMute();
};
$("selSpeed").onchange = e => raid.speed = Number(e.target.value);
$("selDmg").onchange = e => raid.dmgScale = Number(e.target.value);
const pickName = () => window.MRLRaid.NAMES[Math.floor(Math.random() * 20)];
document.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => {
  const user = pickName();
  if (b.dataset.ev === "like") raid.enqueueEvent({ type: "LIKE", user, count: 100 });
  if (b.dataset.ev === "follow") raid.enqueueEvent({ type: "FOLLOW", user: user + Math.floor(10 + Math.random() * 89) });
  if (b.dataset.ev === "share") raid.enqueueEvent({ type: "SHARE", user });
});
document.querySelectorAll("[data-cmd]").forEach(b => b.onclick = () =>
  raid.enqueueEvent({ type: "COMMAND", user: pickName() + Math.floor(1 + Math.random() * 998), cmd: b.dataset.cmd }));
document.querySelectorAll("[data-gift]").forEach(b => b.onclick = () => {
  if (b.dataset.gift === "combo") raid.enqueueEvent({ type: "GIFT", user: "sultan_astralia", tier: 2, repeat: 10 });
  else raid.enqueueEvent({ type: "GIFT", user: pickName(), tier: Number(b.dataset.gift), repeat: 1 });
});
addEventListener("keydown", e => {
  const k = e.key.toUpperCase(), user = "host_test" + Math.floor(1 + Math.random() * 998);
  const map = { F: "FIRE", I: "ICE", H: "HEAL", S: "SHIELD", U: "ULTIMATE" };
  if (map[k]) raid.enqueueEvent({ type: "COMMAND", user, cmd: map[k] });
  else if (k === "L") raid.enqueueEvent({ type: "LIKE", user, count: 100 });
  else if (k === "G") raid.enqueueEvent({ type: "GIFT", user, tier: 1, repeat: 1 });
  else if (k === "M") { if (AudioSys.started) AudioSys.toggleMute(); else AudioSys.start(); }
  else if (k === "A") $("admin").style.display = $("admin").style.display === "block" ? "none" : "block";
});

/* TikFinity: ws lokal dari halaman https — UNVERIFIED di LIVE Studio Raka.
   Browser Source Chromium umumnya mengizinkan ws://127.0.0.1 dari https
   (loopback dianggap secure context), tapi belum terbukti di PC Raka. */
let tikWs = null;
function connectTikFinity() {
  if (tikWs) { tikWs.close(); tikWs = null; $("tikStatus").textContent = "terputus"; return; }
  $("tikStatus").textContent = "menghubungkan…";
  try {
    tikWs = new WebSocket("ws://127.0.0.1:21213/");
    tikWs.onopen = () => $("tikStatus").textContent = "terhubung (payload UNVERIFIED)";
    tikWs.onmessage = e => {
      const ev = raid.normalizeTikFinity(e.data,
        { t1: Number($("mapT1").value || 9), t2: Number($("mapT2").value || 99) });
      if (ev) raid.enqueueEvent(ev);
    };
    tikWs.onerror = () => $("tikStatus").textContent = "gagal — TikFinity Desktop jalan di PC ini?";
    tikWs.onclose = () => { $("tikStatus").textContent = "terputus"; tikWs = null; };
  } catch (e) { $("tikStatus").textContent = "gagal membuka WebSocket"; }
}
$("btnTik").onclick = connectTikFinity;

/* EulerStream: jalur event TANPA aplikasi desktop. Browser Source connect
   langsung wss://ws.eulerstream.com dengan uniqueId + API key dari URL
   (?live=1&src=euler&user=klipcerita_idn&key=...). Key hanya diketik Raka
   di LIVE Studio, tidak pernah masuk repo. Payload UNVERIFIED sampai LIVE
   pertama; reconnect otomatis karena sesi LIVE bisa berjam-jam. */
let eulerWs = null, eulerRetry = 0, eulerTimer = null;
function connectEuler() {
  const user = (Q.get("user") || "klipcerita_idn").replace(/^@/, "");
  const key = Q.get("key") || "";
  if (!key) { $("tikStatus").textContent = "Euler: API key belum ada di URL (&key=...)"; return; }
  $("tikStatus").textContent = "Euler: menghubungkan ke @" + user + "\u2026";
  try {
    eulerWs = new WebSocket("wss://ws.eulerstream.com?uniqueId=" +
      encodeURIComponent(user) + "&apiKey=" + encodeURIComponent(key));
    eulerWs.onopen = () => { eulerRetry = 0;
      $("tikStatus").textContent = "Euler terhubung ke @" + user + " (payload UNVERIFIED)"; };
    eulerWs.onmessage = e => {
      for (const ev of raid.normalizeEuler(e.data,
        { t1: Number($("mapT1").value || 9), t2: Number($("mapT2").value || 99) }))
        raid.enqueueEvent(ev);
    };
    eulerWs.onerror = () => { try { eulerWs.close(); } catch (_) {} };
    eulerWs.onclose = () => {
      eulerWs = null;
      const wait = Math.min(30000, 2000 * Math.pow(2, eulerRetry++));
      $("tikStatus").textContent = "Euler terputus \u2014 coba lagi " + Math.round(wait / 1000) + " dtk";
      clearTimeout(eulerTimer); eulerTimer = setTimeout(connectEuler, wait);
    };
  } catch (e) { $("tikStatus").textContent = "Euler: gagal membuka WebSocket"; }
}
const USE_EULER = Q.get("src") === "euler" || !!Q.get("key");

/* Keadaan representatif untuk screenshot (?state=battle|rage|summoning). */
function setupState(name) {
  const s = S();
  raid.simOn = false;
  if (name === "battle" || name === "rage") {
    s.phaseIdx = name === "rage" ? 2 : 1; s.phaseTime = 84; s.time = 56; s.adapted = true;
    s.bossMaxHp = 11473; s.bossHp = name === "rage" ? 1980 : 7240;
    s.villageHp = name === "rage" ? 38 : 71; s.crystal = 640; s.guardians = 14; s.minions = 4;
    if (name === "rage") s.thresholds.w20 = true;
    window.MRLRaid.NAMES.slice(0, 14).forEach((nm, i) => {
      s.users.set(nm, { total: 900 - i * 47, gift: 0, free: 900 - i * 47 });
    });
    s.users.set("sultan_astralia", { total: 1500, gift: 1500, free: 0 });
    raid.logLines = ["⚡ Hero Skill dari @sultan_astralia · 6× COMBO",
      "💚 @sari.plays Healing Wave — desa +3%",
      "🛡️ @bima_guardian bergabung jadi Guardian!"];
    spawnProjectile(crystalPos(), dragonChest(), 0xffc107, true);
    spawnProjectile(new THREE.Vector3(-2.4, 1.2, 5.6), dragonChest(), 0xff8500, false);
    spawnProjectile(new THREE.Vector3(2.2, 1.2, 5.8), dragonChest(), 0x90e0ef, false);
    spawnFloat("⚡ HERO SKILL -700", "#ffc107", true,
      dragonChest().add(new THREE.Vector3(0, 1.6, 0)));
  } else if (name === "summoning") {
    s.phaseIdx = 0; s.phaseTime = 11; s.guardians = 6;
  }
}

/* ---------------- loop ---------------- */
let lastTs = performance.now(), hudTimer = 0, elapsed = 0, lastPhase = -1;
function frame(ts) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
  elapsed += rawDt;
  raid.tick(rawDt);
  handleFx(raid.drainFx());
  const s = S();
  if (s.phaseIdx !== lastPhase) { lastPhase = s.phaseIdx; AudioSys.setTrack(AudioSys.trackForPhase()); }
  animateDragon(elapsed, rawDt);
  syncGuardians(elapsed);
  // Parallax backdrop + goyang kamera halus (kedalaman terasa, dragon tetap subjek).
  const sway = Math.sin(elapsed * 0.24) * 0.35;
  bgFar.position.x = sway * 0.4; bgNear.position.x = sway * 0.9;
  const shake = s.shake > 0 ? s.shake * 0.012 : 0;
  camera.position.x += ((CAM_BASE.x * (camera.aspect < 0.62 ? 1.22 : camera.aspect < 0.8 ? 1.08 : 1) + sway) - camera.position.x) * 0.04
    + (Math.random() - 0.5) * shake;
  camera.position.y += (CAM_BASE.y - camera.position.y) * 0.04 + (Math.random() - 0.5) * shake;
  camera.lookAt(CAM_LOOK);
  fireflies.rotation.y = elapsed * 0.02;
  fireflies.position.y = Math.sin(elapsed * 0.8) * 0.25;
  lanterns.material.color.setHSL(0.09, 0.95, 0.55 + Math.sin(elapsed * 5) * 0.06);
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.t += rawDt / p.dur;
    if (p.t >= 1) { scene.remove(p.sp); p.sp.material.dispose(); projectiles.splice(i, 1); continue; }
    p.sp.position.lerpVectors(p.from, p.to, p.t);
    p.sp.position.y += Math.sin(p.t * Math.PI) * 1.1;
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += rawDt;
    const pos = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.vel.length; j++) {
      b.vel[j].y -= 3.2 * rawDt;
      pos.setXYZ(j, pos.getX(j) + b.vel[j].x * rawDt,
        pos.getY(j) + b.vel[j].y * rawDt, pos.getZ(j) + b.vel[j].z * rawDt);
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = 1 - b.t / b.life;
    if (b.t >= b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); }
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += rawDt;
    const v = f.at.clone(); v.y += f.t * 1.5; v.project(camera);
    f.el.style.left = ((v.x * 0.5 + 0.5) * 100) + "%";
    f.el.style.top = ((-v.y * 0.5 + 0.5) * 100) + "%";
    f.el.style.opacity = Math.max(0, 1 - f.t / 1.6);
    if (f.t > 1.6) { f.el.remove(); floats.splice(i, 1); }
  }
  hudTimer -= rawDt;
  if (hudTimer <= 0) { hudTimer = 0.12; updateHud(); }
  renderer.render(scene, camera);
}

buildWorld().then(() => {
  const st = Q.get("state");
  if (st) setupState(st);
  if (!st) showBanner("SUMMONING", "Ketik FIRE / ICE / HEAL / SHIELD · Follow = jadi Guardian");
  updateHud();
  window.__mrlReady = true;
  $("loading").style.display = "none";
  if (LIVE) { if (USE_EULER) connectEuler(); else connectTikFinity(); }
  requestAnimationFrame(frame);
  window.MRL = { raid, THREE, scene, camera, renderer,
    debug: () => ({ ...raid.debug(), projectiles: projectiles.length,
      guardiansShown: guardianInst.length ? guardianInst[0].inst.count : 0 }) };
}).catch(err => {
  if (window.__mrlBootError) window.__mrlBootError(err && err.message || err);
  else $("loading").innerHTML = "Gagal memuat Astralia<small>" + String(err && err.message || err) + "</small>";
  console.error(err);
});
