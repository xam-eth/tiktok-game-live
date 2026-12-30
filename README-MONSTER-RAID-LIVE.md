# MONSTER RAID LIVE — Three.js / WebGL

Versi utama untuk TikTok LIVE: halaman web 3D (Three.js + WebGL) yang
di-deploy ke Vercel dan ditambahkan sebagai **Browser Source / sumber URL**
di TikTok LIVE Studio. Model 3D-nya aset Blender original yang sama dengan
versi Godot desktop (`~/workspace/monster-raid-live-godot/`, tetap disimpan
sebagai versi desktop).

**URL live:** https://monster-raid-live.vercel.app

## Cara menambahkan ke TikTok LIVE Studio

1. Buka TikTok LIVE Studio, buat scene portrait **1080×1920** (9:16).
2. Tambahkan sumber **Browser Source** (sumber browser/URL).
3. Isi URL mode LIVE asli:
   `https://monster-raid-live.vercel.app/?live=1`
4. Atur lebar **1080**, tinggi **1920**, posisikan memenuhi kanvas.
5. Jalankan **TikFinity Desktop** di PC yang sama dan sambungkan ke akun
   TikTok yang LIVE (game menghubungi `ws://127.0.0.1:21213/`).
6. Suara: klik tombol **🔇 suara** kecil di kanan bawah halaman (atau buka
   dengan `?live=1&sound=1`); browser membatasi autoplay audio. Tombol
   **M** = mute. Pastikan audio Browser Source ikut tertangkap LIVE Studio.
7. Mulai LIVE. Raid berjalan otomatis berputar (Summoning → Battle → Rage →
   Final Assault → Result → raid berikutnya).

> ⚠️ Payload TikFinity masih **UNVERIFIED** sampai capture asli di PC LIVE,
> dan koneksi `ws://127.0.0.1` dari halaman https belum teruji di LIVE
> Studio Raka. Uji dulu di LIVE percobaan/private sebelum LIVE publik.
> Bila Browser Source tidak bisa menghubungi TikFinity lokal, cadangan:
> buka URL yang sama di Chrome PC LIVE lalu Window Capture.

## Mode URL

| URL | Fungsi |
|---|---|
| `/` atau `/?sim=1` | Demo simulator penonton (attract mode), kecepatan 4×, damage 10× |
| `/?live=1` | Mode asli: balance GDD 1×, simulator mati, auto-sambung TikFinity |
| `/?admin=1` | Panel admin (pause/reset/emergency/test event/gift mapping) |
| `/?sound=1` | Coba nyalakan audio saat halaman dibuka |
| `/?q=low` | Performa ringan: tanpa bayangan, piksel 1×, partikel lebih sedikit |
| `/?state=battle` | Keadaan Battle representatif (screenshot/cek visual) |

Parameter bisa digabung, mis. `?live=1&admin=1`.
Keyboard test: **F** FIRE, **I** ICE, **H** HEAL, **S** SHIELD, **U** ULTIMATE,
**L** Like, **G** Gift, **M** mute, **A** panel admin.

## Gameplay (port v0.3)

Siklus raid 240 detik, HP boss + crystal adaptif dari aktivitas Summoning,
command FIRE/ICE/HEAL/SHIELD/ULTIMATE dengan cooldown 3 dtk/pengguna, vote
mayoritas pengguna unik, Follow merekrut Guardian, gift 3 tier dengan cap
**2,5% HP maks boss** (gift membeli momen/spektakel, bukan kemenangan
instan; interaksi gratis tetap menentukan), combo diminishing, anti-jenuh
heal/shield/slow, threshold boss 70/40/20, gelar MVP Guardian / Legendary
Supporter / Community Hero. Detail: `docs/SPEC-MVP.md`, `docs/BALANCE.md`,
`config/balance.json`.

## Teknik render (dari referensi video Raka)

- Dunia 3D WebGL sungguhan: arena + Shadow Dragon + Guardian + minion dari
  model Blender original (`.glb`), kamera 3/4 portrait, dragon berpijak di
  plaza dengan bayangan kontak + bayangan cahaya bulan.
- Tekstur prosedural canvas ditempel ke permukaan: batu plaza, genteng atap,
  tanah, batu karang, siluet gunung backdrop, sprite partikel.
- **Instancing** (`InstancedMesh`): Guardian per submesh (24 instans, warna
  jubah per instans), bintang (320), lentera plaza, pohon pinus jauh.
- **LOD** (`THREE.LOD`) menara jaga jauh + anggaran performa: pixel ratio
  dibatasi, pool proyektil/partikel dibatasi, mode `?q=low`.
- Parallax kedalaman: dua lapisan siluet gunung + bintang + bulan sabit di
  belakang arena, bergeser halus mengikuti goyang kamera.
- Animasi prosedural node bernama dragon (Head/WingL/WingR/ArmL/ArmR/Tail/
  CrystalCore): napas pivot kaki, kepak sayap, lunge, hit flash, tint ICE,
  glow Rage, rune summoning, kubah shield, proyektil 3D, kunang-kunang.

## Struktur

```
index.html            HUD + admin + importmap Three.js (vendor lokal)
js/raid.js            logika raid murni v0.3 (tanpa DOM, diuji Node)
js/main.js            scene Three.js, HUD, audio WebAudio, TikFinity client
js/model-*.js         model .glb base64 per model (push GitHub hanya teks, dipecah <1MB/file)
js/audio-*.js         musik loop fase + 23 SFX base64 OGG per trek (sintesis original)
js/vendor/            Three.js 0.160.0 + GLTFLoader (MIT, vendor lokal)
tests/logic.test.js   uji logika: node tests/logic.test.js
tools/embed_assets.py regenerasi embed dari aset versi Godot/Blender
docs/ config/         spesifikasi, balancing, konfigurasi
```

Three.js 0.160.0 di-vendor lokal di `js/vendor/` (three.module.js +
GLTFLoader + BufferGeometryUtils, lisensi MIT) supaya Browser Source tidak
bergantung CDN saat LIVE dan halaman jalan tanpa build step.

## Audio

Musik loop per fase (Summoning/Battle/Rage) crossfade + ducking saat gift
tier 3/Ultimate, 23 SFX event raid dengan anti-spam (cooldown per suara,
maks 2 suara sama bersamaan). Semua sintesis original. Audio mulai setelah
klik tombol suara / `?sound=1` karena kebijakan autoplay browser.
