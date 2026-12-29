# MONSTER RAID LIVE — Spesifikasi MVP v0.3

Sumber: GDD v1.0 dari Raka, diterima 2026-12-29. Dokumen ini menetapkan
keputusan yang di GDD masih terbuka, supaya development bisa jalan tanpa
menebak. Keputusan bisa diubah Raka; perubahan dicatat di sini.

## Keputusan yang ditetapkan

| Hal | Keputusan MVP | Alasan |
|---|---|---|
| Format LIVE | Portrait 9:16, kanvas logis 540×960 (skala ke 1080×1920) | Penonton TikTok LIVE mayoritas HP portrait; layout GDD diadaptasi ke safe-area chat/gift |
| Bentuk aplikasi | Browser lokal dulu (`index.html`, tanpa build), bungkus Electron/.exe setelah gameplay terbukti | Logika sama; Window Capture / Browser Source dua-duanya bisa; iterasi tercepat |
| Engine render | HTML5 Canvas 2D (tanpa dependensi) untuk prototipe; migrasi Phaser 3 bila animasi/aset sprite masuk | Nol instalasi, langsung jalan di PC mana pun; struktur sistem tetap terpisah per modul logika |
| Aset visual | Original: arena Astralia + sprite Shadow Dragon (v0.2, `assets/`), Guardian/minion prosedural, fallback prosedural bila aset gagal dimuat | Tanpa lisensi pihak ketiga; animasi sprite berupa transformasi, frame-by-frame menyusul bila perlu |
| Penyimpanan | Lokal, in-memory per sesi | Cloud/leaderboard persisten bukan syarat MVP (GDD §9) |
| Event bridge | TikFinity Desktop, `ws://127.0.0.1:21213/` | Sesuai GDD §6; **payload UNVERIFIED** sampai capture asli di PC LIVE Raka |
| Boss MVP | Shadow Dragon saja, 4 perilaku AI | Sesuai GDD §1/§5; Inferno Golem & Frost Serpent future update |
| Durasi raid | 240 detik: Summon 20 + Battle 120 + Rage 45 + Final 30 + Result 25 | GDD §3; mode demo mempercepat untuk pengujian |

## Aturan yang mengikat (dari GDD)

- Gift membeli **momen/spektakel**, bukan kemenangan instan: damage satu
  gift dibatasi maks. 2,5% HP maksimum boss; combo memakai diminishing
  return (akar kuadrat jumlah), bukan linear tanpa batas.
- Interaksi gratis selalu berguna: Like mengisi Crystal Energy, Comment
  mengendalikan elemen, Follow merekrut Guardian, HEAL/SHIELD bisa dari
  command gratis.
- Command dihitung per pengguna unik dengan cooldown; Elemental Majority
  Vote memakai pengguna unik, bukan jumlah pesan.
- Like kumulatif dari TikFinity harus diubah jadi delta; total yang sama
  tidak boleh dihitung dua kali.
- Boss tetap menyerang desa saat LIVE sepi (AI otomatis), jadi layar
  tidak pernah diam.
- Tiga gelar hasil raid: MVP Guardian (kontribusi total), Legendary
  Supporter (gift), Community Hero (interaksi gratis).
- Tidak menjanjikan hadiah uang/keuntungan finansial dari gift.

## Balance v0.3 (adaptif, hasil stress test)

Lihat `config/balance.json` dan `docs/BALANCE.md`. Nilai command/gift
mengikuti contoh GDD §5 (FIRE 30, ICE 20+slow, Ultimate 2.000,
gift 150/700/2.000), tetapi HP boss tidak lagi tetap 100.000:
simulasi `tests/stress-balance.js` menunjukkan HP tetap hanya bisa
dimenangkan ±1.000 penonton konkuren (win 0% di 10–300 penonton).
Sejak v0.3 HP boss ditetapkan di akhir Summoning dari aktivitas
terukur (diklem 700–160.000, +6%/level), crystal Ultimate adaptif
1.000–6.000 (maks ±1 Ultimate/45 dtk), Ultimate dibatasi 5% HP maks,
bonus vote 2% HP maks, cap gift 2,5% juga berlaku di Final Assault,
dan HEAL/SHIELD/ICE punya anti-jenuh supaya tidak permanen di
penonton besar. Hasil simulasi: win 40/65/75/80/65% pada
10/30/100/300/1.000 penonton konkuren (asumsi laju di BALANCE.md,
belum dari LIVE asli). Ambang tier gift berdasarkan nilai koin dapat
diubah di dashboard admin karena katalog gift berbeda per negara.
Mode demo (speed + simulator + skala damage) tetap ada untuk menilai
loop tanpa event asli; HP adaptif mengikuti skala damage demo.

## Gerbang sebelum LIVE asli

1. Capture payload TikFinity asli di PC target LIVE (chat/gift/like/
   follow), jadikan fixture tersanitasi, kunci normalizer ke bentuk itu.
   Sampai itu terjadi statusnya **UNVERIFIED**.
2. Uji Window Capture vs Browser Source di TikTok LIVE Studio pada PC
   streamer (akses localhost/origin).
3. Stress test headless selesai v0.3 (`tests/stress-balance.js`,
   `docs/BALANCE.md`); ulangi dengan laju event dari capture LIVE asli.
4. Satu sesi LIVE pendek, bandingkan engagement/gift vs baseline tanpa
   game selama beberapa sesi (GDD §10), bukan satu sesi ramai.

## Di luar MVP

Multiple boss/arena, akun persisten, progresi lanjutan, leaderboard
cloud, Inferno Golem, Frost Serpent.
