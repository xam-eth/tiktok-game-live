# MONSTER RAID LIVE — MVP v0.3

Game TikTok LIVE **Community vs Boss**: penonton jadi Guardians di dunia
Astralia dan melawan Shadow Dragon bersama-sama lewat Like, Comment,
Follow, dan Gift. Streamer jadi host, game berjalan otomatis.

## Cara menjalankan (prototipe)

Buka `index.html` di browser (klik dua kali, tanpa instalasi/build).
Area game portrait 9:16 di kiri adalah yang di-capture TikTok LIVE
Studio (Window Capture / Browser Source); dashboard admin di kanan
tidak ikut ter-capture.

Default demo: speed 4×, skala damage 10×, simulator penonton ON —
supaya siklus raid 4 menit bisa dinilai tanpa event LIVE asli.
Untuk balance GDD asli: speed 1×, skala damage 1×, simulator OFF.

## Yang sudah jalan di v0.3

- Siklus raid 240 detik: Summoning 20 → Battle 120 → Rage 45 →
  Final Assault 30 → Result 25, lalu raid berikutnya otomatis
  (boss naik level kalau menang).
- Balance adaptif v0.3 (hasil stress test, `docs/BALANCE.md`): HP
  boss ditetapkan di akhir Summoning dari aktivitas Guardians
  terukur (700–160.000) supaya komunitas kecil bisa menang dan
  komunitas besar tetap tertantang; crystal Ultimate adaptif,
  cap Ultimate/vote sebagai % HP boss, anti-jenuh HEAL/SHIELD/ICE,
  dan perbaikan performa antrean/FX untuk banjir event.
- Art v0.3: arena Astralia sudut kamera 3/4 lukisan original
  (`assets/arena-astralia.jpg`: jalan desa diagonal, kastil, pulau
  melayang, plaza Ancient Crystal) + sprite Shadow Dragon 2D pose
  berdiri 3/4 (`assets/shadow-dragon.webp`, core crystal di dada)
  yang berpijak di plaza dengan bayangan kontak, napas dari pivot
  kaki, cincin rune summoning di tanah, glow rage + bara,
  tint beku saat ICE slow, flash putih saat kena hit, Guardian chibi
  (pedang/perisai/tongkat), minion bayangan, desa berasap/terbakar saat
  Village HP rendah, kunang-kunang, dan vignette. Bila aset gagal dimuat,
  fallback prosedural v0.1 tetap dipakai. AI boss:
  serangan berkala ke desa, Shadow Wave di HP 70%, minion di 40%,
  Rage di 20%.
- Like = Crystal Energy → Ultimate komunitas; Comment FIRE/ICE/HEAL/
  SHIELD/ULTIMATE dengan cooldown per pengguna + Elemental Majority
  Vote (pengguna unik); Follow = rekrut Guardian; Share = +energi.
- Gift 3 tier (Magic Attack / Hero Skill / Legendary Ultimate),
  combo recognition dengan diminishing return, damage satu gift
  dibatasi 2,5% HP maksimum boss.
- HUD portrait: HP boss, Village HP, timer fase, Guardians, Crystal,
  leaderboard Top Guardians, combat log, hint command.
- Hasil raid: MVP Guardian, Legendary Supporter, Community Hero.
- Dashboard admin: pause/reset/raid berikutnya/emergency stop,
  test event, gift mapping berdasarkan nilai koin, statistik sesi,
  suara sintesis opsional.
- Klien TikFinity `ws://127.0.0.1:21213/` dengan normalizer defensif
  (termasuk delta like kumulatif anti hitung ganda).

## Status jujur / belum terverifikasi

- **Payload TikFinity UNVERIFIED** — belum ada capture asli dari PC
  LIVE; normalizer adalah dugaan defensif, bukan bentuk resmi.
  Gerbangnya sama seperti TROLL WARS Phase 0.
- Art v0.3 adalah aset original untuk game ini (bukan lisensi pihak
  ketiga); animasi sprite masih transformasi (napas/lunge/glow dari
  pivot kaki), belum frame-by-frame.
- Belum dibungkus .exe (Electron) dan belum diuji di TikTok LIVE
  Studio; browser lokal adalah bentuk MVP yang ditetapkan di
  `docs/SPEC-MVP.md`.
- Balance v0.3 dikalibrasi simulasi headless dengan asumsi laju
  penonton eksplisit (`docs/BALANCE.md`), belum divalidasi volume
  penonton LIVE sebenarnya.

## Uji

`node tests/logic.test.js` — logika game headless (simulator, fase,
damage cap gift, normalizer, delta like).
`node tests/stress-balance.js` — simulasi balancing 10–1.000 penonton;
`--stress` untuk banjir event, `--sensitivity` untuk laju 0,5×/2×.
