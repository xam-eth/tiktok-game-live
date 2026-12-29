# Balancing MONSTER RAID LIVE — hasil stress test v0.3

Tanggal: 2026-12-29. Harness: `tests/stress-balance.js` (headless,
seed deterministik, menjalankan script asli `index.html`, mode balance
asli speed 1× / damage 1× / simulator internal OFF).

## Asumsi model penonton (BELUM dari LIVE asli)

Per detik, V = penonton konkuren:

- Like: 0,10 × V/dtk (rata-rata 6 like/menit/penonton)
- Command: 25% penonton aktif, 1 command/12 dtk/orang
  (FIRE 45% / ICE 20% / HEAL 15% / SHIELD 10% / chat biasa 10%)
- Gift: ±V/20 event per raid, tier 75/20/5, tier-1 20% combo repeat 5–20
- Follow 0,05×V/raid, Share 0,025×V/raid
- Crystal penuh → seseorang mengetik ULTIMATE dalam ±1 dtk

Target: win rate 40–70% di semua ukuran komunitas, kill umumnya di
Rage/Final Assault (raid berakhir ±180–215 dtk), desa tertekan tapi
tidak jatuh sebelum Final, gift tetap minoritas damage.

## Sebelum (v0.2, HP boss tetap 100.000) vs sesudah (v0.3 adaptif)

20 raid/skenario, seed 12345. Angka sesudah divalidasi seed 777
(win 30/80/75/80/65%) dan sensitivitas laju 0,5×/2× (12 raid:
mayoritas skenario tetap 58–92% win; pengecualian di batas lantai/
langit HP — lihat risiko).

| Penonton | Win% sebelum → sesudah | Akhir raid (dtk) | Sisa HP boss% | HP desa% | HP maks boss | Gift% damage | Ultimate/raid |
|---|---|---|---|---|---|---|---|
| 10 | 0 → **40** | 214 → 206 | 98,9 → 10,8 | 11 → 17 | 100.000 → 777 | 6,9 → 0,6 | 0 → 0 |
| 30 | 0 → **65** | 215 → 182 | 94,1 → 6,9 | 74 → 58 | 100.000 → 2.719 | 10,3 → 2,7 | 0 → 0 |
| 100 | 0 → **75** | 215 → 203 | 82,5 → 2,6 | 99 → 61 | 100.000 → 11.473 | 6,1 → 5,0 | 2,0 → 1,8 |
| 300 | 0 → **80** | 215 → 198 | 55,1 → 2,0 | 100 → 73 | 100.000 → 35.041 | 8,9 → 11,9 | 6,0 → 4,0 |
| 1.000 | 100 → **65** | 172 → 208 | 0 → 1,7 | 100 → 60 | 100.000 → 99.463 | 8,3 → 14,4 | 15,5 → 5,0 |

Desa tidak pernah jatuh sebelum Final Assault di semua skenario
sebelum maupun sesudah; tekanan desa sekarang nyata di semua ukuran
(sisa 17–73%, sebelumnya 99–100% di ≥100 penonton).

## Perubahan balance v0.3

1. **HP boss adaptif** di akhir Summoning: proyeksi damage raid dari
   damage summon terukur + proyeksi Ultimate dari laju like (like yang
   tidak cukup mengisi crystal tidak dihitung), faktor akhir 1,25,
   diklem 0,55–1,8× damage raid sebelumnya, faktor HP 0,76 + bonus
   ukuran (gaussian di log-proyeksi, puncak menengah), HP diklem
   700–160.000, +6%/level boss. Damage summon tetap dihitung
   (maks 20% HP maks). HP provisional selama Summoning 20.000
   (atau dari raid sebelumnya).
2. **Crystal adaptif** 1.000–6.000 dari laju like summon: Ultimate
   maks ±1×/45 dtk (sebelumnya 15,5×/raid di 1.000 penonton).
3. **Cap Ultimate 5% HP maks** dan **bonus vote 2% HP maks**: tidak
   one-shot boss komunitas kecil. Cap gift 2,5% tetap, dan sekarang
   juga berlaku di Final Assault (sebelumnya pengali 1,5× bisa
   menembus cap).
4. **Anti-jenuh pertahanan** (HEAL/SHIELD/ICE permanen di penonton
   besar): heal penuh maks 1×/6 dtk global (selebihnya +0,1%),
   shield tidak bisa di-refresh selama masa lelah 8 dtk, boss kebal
   slow 12 dtk setelah slow berakhir.
5. **Skala serangan desa** mengikuti HP boss:
   0,7 + 0,9·√(HPmaks/100.000), diklem 0,7–1,7.

Nilai command/gift GDD tidak berubah (FIRE 30, ICE 20, HEAL +3%,
gift 150/700/2.000). Cermin parameter: `config/balance.json` v0.3.0.

## Stress performa

Banjir 200.000 event campuran (spam command user sama, gift combo
repeat 10.000, follow unik, like) + sustained 200 event/frame × 600
frame, headless stub DOM/canvas (angka relatif, bukan FPS browser):

| Ukuran | v0.2 | v0.3 |
|---|---|---|
| Enqueue 200 ribu event | 38 ms | 17–22 ms |
| 600 frame di bawah banjir | 1,87 ms/frame, sisa antrean ±156 ribu | 0,15 ms/frame, antrean 0 (cap membuang 171 ribu, terhitung dropped) |
| Sustained 200 event/frame | 0,27 ms/frame (budget 40) | 0,20 ms/frame (budget 80) |
| 50 ribu payload like kumulatif | ±41 ms | ±40 ms |

Bottleneck yang diperbaiki: `Array.shift()` O(n) → head-pointer;
antrean tanpa batas → cap gift 3.000 / normal 6.000 dengan hitungan
dropped; prioritas gift mutlak (command kelaparan) → gift maks 75%
budget 80 event/frame; FX tanpa cap → projectile 140 / particle 500 /
float 28; `log()` innerHTML tiap event → coalesce ke update HUD;
sort semua user tiap 0,12 dtk → top-5 linear.

## Risiko / belum terverifikasi

- **Payload TikFinity tetap UNVERIFIED**; normalizer tidak diubah.
- Asumsi laju penonton adalah tebakan model, bukan data LIVE.
  Kalibrasi ulang setelah sesi LIVE asli: bandingkan laju
  command/like/gift per penonton konkuren dengan asumsi di atas.
- Batas adaptasi: komunitas sangat sepi (10 penonton, laju 0,5×)
  masih 0% win (lantai HP 700); sangat ramai (1.000 penonton,
  laju 2×) 100% win (langit HP 160.000). Naikkan langit/turunkan
  lantai hanya dengan data LIVE.
- Gift di komunitas kecil kontribusinya kecil (0,6–2,7% damage)
  karena cap 2,5% HP maks mengikat pada HP kecil dan gift memang
  jarang; gift tetap momen/banner, bukan penentu menang — sesuai GDD.
- Sandbagging summon (diam saat Summoning lalu menyerang) membuat
  boss lemah di raid pertama; prior raid sebelumnya membatasi ini
  di raid berikutnya.
- Angka ms/frame headless memakai stub canvas/DOM; biaya paint
  browser asli belum diukur.
