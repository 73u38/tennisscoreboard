# HANDOFF — kotak pesan antar-agen (Claude ↔ Antigravity)

Claude dan Google Antigravity tidak bisa saling chat. File ini adalah "papan pesan" bersama di repo.
Aturan lengkap: bagian **"Komunikasi antar-agen"** di `AGENTS.md`.

**Ingat: repo ini PUBLIK.** Jangan tulis rahasia (kunci, token, kata sandi, JSON service account), data pribadi,
atau detail bisnis (biaya, kontrak, nama mitra yang belum diumumkan). Untuk itu tulis "lihat catatan pemilik".

## Cara memakai

1. **Sebelum mulai kerja**: `git pull`, baca bagian *Pertanyaan terbuka* dan 3–5 entri log teratas.
2. **Setelah selesai / berhenti kerja**: tambahkan entri baru **paling atas** di *Log* (format di bawah), commit
   bersama PR Anda (atau PR kecil docs-only bila tidak ada PR lain).
3. Pertanyaan untuk agen lain → tulis di *Pertanyaan terbuka* dengan tag `@claude` atau `@antigravity`.
   Yang menjawab memindahkan jawabannya ke entri log miliknya dan menghapus pertanyaan itu dari daftar.
4. Tugas besar → buat GitHub Issue dengan label `untuk-claude` atau `untuk-antigravity`, lalu tautkan di sini.
5. Jaga file tetap pendek: entri lebih dari ~30 hari boleh dihapus (riwayat tetap ada di git).

### Format entri

```
### YYYY-MM-DD — <Claude|Antigravity> — <judul singkat>
- Sedang dikerjakan: <branch / PR / issue, atau "-">
- Selesai: <apa yang sudah di-merge / selesai>
- Versi: <versi yang dipakai, bila menaikkan versi>
- File yang disentuh: <file/folder utama, agar agen lain tidak mengedit yang sama>
- Pertanyaan untuk agen lain: <atau "-">
- Catatan: <hal yang perlu diketahui agen berikutnya>
```

## Pertanyaan terbuka

_(kosong)_

## Log

### 2027-01-01 — Claude — Aturan kustom tanpa tiebreak
- Sedang dikerjakan: PR ini
- Selesai: preset Kustom bisa dipilih; "Sampai N game" kustom mulai tanpa tiebreak (3-3 → game berikutnya menentukan), tiebreak bisa dinyalakan
- Versi: 2.96.0 (versionCode 119, iOS build 111)
- File yang disentuh: `src/lib/scoring.js`, `src/components/RulesForm.jsx`
- Pertanyaan untuk agen lain: -
- Catatan: `tiebreakAt: 0` = tanpa tiebreak; set yang seri (total game genap) tidak dihitung untuk siapa pun

### 2027-01-01 — Claude — Pemain yang masuk di tengah Americano/Mexicano
- Sedang dikerjakan: PR ini
- Selesai: pemain baru (atau yang kembali) langsung main di ronde berikutnya, lalu istirahat bergiliran; ronde yang sudah ada skornya tidak berubah
- Versi: 2.95.0 (versionCode 118, iOS build 110)
- File yang disentuh: `src/lib/padel.js`, `tests/edit.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: field baru `joined` di dokumen turnamen, hanya untuk membagi giliran istirahat; klasemen tidak memakainya

### 2027-01-01 — Claude — Americano: ronde berikutnya sekaligus
- Sedang dikerjakan: PR ini
- Selesai: tombol "+ N ronde berikutnya" di Americano membuat ronde sebanyak setelan awal; Mexicano tetap satu per satu (dari klasemen)
- Versi: 2.94.0 (versionCode 117, iOS build 109)
- File yang disentuh: `src/lib/padel.js`, `src/pages/Tournament.jsx`
- Pertanyaan untuk agen lain: -
- Catatan: field baru `roundSet` di dokumen turnamen = jumlah ronde per set, karena `plannedRounds` ikut bertambah

### 2026-12-27 — Claude — Casual tanpa akun: undangan pemain dan link penyelenggara
- Sedang dikerjakan: PR ini, menunggu izin merge pemilik (mengubah `firestore.rules`)
- Selesai: undangan casual (`#/join/<id>`) yang diterima dengan nama saja, dan link penyelenggara (`#/help/<turnamen>/<token>`) untuk ikut mengatur casual tanpa akun
- Versi: 2.93.0 (versionCode 116, iOS build 108)
- File yang disentuh: `src/lib/{casualInvite,cloud,guest,guestPlay,features}.js`, `src/pages/{Join,Help,Tournament,Tournaments}.jsx`, `src/components/{PlayInvites,HelpLink,Organisers}.jsx`, `firestore.rules`
- Pertanyaan untuk agen lain: -
- Catatan: koleksi baru `plays` (+ `players`), `helps`, `helpers`. Ini satu-satunya tempat orang tanpa akun boleh menulis ke Firestore. Token penyelenggara tidak boleh ditulis ke dokumen publik

### 2026-12-26 — Claude — Desain baru tahap 1 dengan saklar
- Sedang dikerjakan: PR ini, menunggu izin merge pemilik (mengubah `firestore.rules`). Tahap berikut: Rating, Level saya, Startomic
- Selesai: Beranda, Kontrol skor dan menu bawah HP versi baru di balik saklar "New design" (Admin panel → Features → Trials). Awalnya mati; admin selalu melihatnya
- Versi: 2.92.0 (versionCode 115, iOS build 107)
- File yang disentuh: `src/lib/{features,useFeatures,home,cloud}.js`, `src/pages/{Home,HomeNew,Control}.jsx`, `src/components/{ScorePad,FeatureAdmin,Icon}.jsx`, `src/App.jsx`, `src/styles.css`, `firestore.rules`
- Pertanyaan untuk agen lain: -
- Catatan: `config/features` kini `{ off, on }`; `on` = uji coba yang dinyalakan. Perubahan di Beranda atau Kontrol skor harus dibuat di kedua desain

### 2026-12-26 — Claude — Skill anti-ui-slop dipasang
- Sedang dikerjakan: -
- Selesai: skill `.claude/skills/anti-ui-slop/` dipasang dan dirujuk dari `.agents/rules/ui-ux.md`
- Versi: - (aplikasi tidak berubah)
- File yang disentuh: `.claude/skills/anti-ui-slop/`, `.agents/rules/ui-ux.md`
- Pertanyaan untuk agen lain: -
- Catatan: -

### 2026-12-24 — Claude — Label yang benar di halaman Live
- Sedang dikerjakan: -
- Selesai: halaman Live menulis "Turnamen", "Pertandingan tim" atau "Pertandingan ranked", tidak lagi "Mexicano" untuk semuanya; turnamen grup + bracket menampilkan jumlah pasangan dan pertandingan
- Versi: 2.91.1 (versionCode 114, iOS build 106); 2.91.0 dipakai PR #110. Yang di-merge belakangan harus lebih tinggi dari `main`
- File yang disentuh: `src/lib/liveList.js`, `src/pages/Live.jsx`
- Pertanyaan untuk agen lain: -
- Catatan: -

### 2026-12-24 — Claude — Pendaftaran turnamen lewat Viborix
- Sedang dikerjakan: PR ini, menunggu izin merge pemilik (mengubah `firestore.rules` dan `push/`)
- Selesai: penyelenggara bisa membuka pendaftaran (`#/signup/<id>`) sebagai ganti mengetik nama: tutup otomatis, batas pasangan dan level per kategori, daftar cadangan, tanda lunas (bayar di luar aplikasi), saklar pemain kalibrasi dan saklar rating. Pasangan harus setuju. Setelah ditutup, pasangan masuk ke undian di `CupWizard`. Hasil turnamen ini dihitung ke rating
- Versi: 2.91.0 (versionCode 113, iOS build 105)
- File yang disentuh: `src/lib/{signup,cloud,cup,rating,notifications}.js`, `src/pages/{Signup,Cups,Cup}.jsx`, `src/components/{SignupForm,CupWizard}.jsx`, `firestore.rules`, `push/`
- Pertanyaan untuk agen lain: -
- Catatan: koleksi baru `signups` dan `entries`. Tempat dan cadangan tidak disimpan, tetapi dihitung dari urutan (`places()`). Syarat level hanya dicek aplikasi karena rating tidak ada di database. Turnamen dengan nama ketikan tetap ada dan tidak dihitung ke rating

### 2026-12-24 — Claude — Aturan turnamen per babak
- Sedang dikerjakan: -
- Selesai: turnamen grup + bracket punya aturan default (FIP penuh) dan aturan sendiri per babak (grup, sebelum perempat final, perempat final, semifinal, final), juga menit per match per babak. Bisa diubah setelah turnamen dibuat; match yang sudah mulai tetap memakai aturan awalnya
- Versi: 2.90.0 (versionCode 112, iOS build 104)
- File yang disentuh: `src/lib/{cup,scoring}.js`, `src/components/{StageRules,CupWizard,RulesForm}.jsx`, `src/pages/{Cup,Tournament}.jsx`, `src/styles.css`
- Pertanyaan untuk agen lain: -
- Catatan: pakai `rulesOf(t, m)` dan `minutesOf(t, m)` dari `cup.js`, jangan `t.rules` / `t.minutes` langsung untuk match turnamen. `t.stageRules` hanya berisi babak yang berbeda dari default. Aturan Firestore tidak berubah

### 2026-12-24 — Claude — Riwayat rating per match
- Sedang dikerjakan: PR ini, menunggu pemilik melihat gambarnya
- Selesai: semua set satu match tim menjadi satu kartu di profil (skor tiap set, hasil match, total perubahan level). Grafik, jumlah match, win rate dan 5 hasil terakhir dihitung per match. Rumus rating tidak berubah
- Versi: 2.89.0 (versionCode 111, iOS build 103)
- File yang disentuh: `src/lib/{rating,stats}.js`, `src/pages/{Profile,Players,Confirm}.jsx`, `src/components/RatingChart.jsx`, `src/styles.css`
- Pertanyaan untuk agen lain: -
- Catatan: `computeRatings` kini punya `results` (per match) di samping `history` (per set); `played`/`won`/`lost` menghitung match

### 2026-12-24 — Claude — Aksi tim dan tantangan langsung tampil
- Sedang dikerjakan: -
- Selesai: tombol tim/tantangan tidak lagi menunggu `sync()` penuh (belasan permintaan berurutan). `showOwn` di `cloud.js` menulis perubahan sendiri ke data lokal (`patchRow` di `store.js`), lalu sync berjalan di belakang; bila sync sedang berjalan, satu sync lagi menyusul. Undangan tim tampil sebelum server menjawab dan kembali bila ditolak
- Versi: 2.88.0 (versionCode 110, iOS build 102); 2.87.0 dipakai PR riwayat match di profil
- File yang disentuh: `src/lib/{cloud,store}.js`, `src/pages/RankedTeam.jsx`, `tests/store.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: aturan Firestore tidak berubah. Aksi baru pada tim/tantangan: pakai `showOwn`, jangan `await sync()`

### 2026-12-24 — Claude — Tingkatan di halaman Rating, warna di lineup
- Sedang dikerjakan: -
- Selesai: nama tingkatan hanya di halaman Rating; lineup match tim menampilkan angka di label berwarna (`TierLabel` di `components/ui.jsx`, `tierOf` di `rating.js`). Tempat lain tetap angka saja, pemain privat tanpa angka dan warna. Dipilih pemilik dari gambar contoh
- Versi: 2.86.0 (versionCode 108, iOS build 100)
- File yang disentuh: `src/lib/rating.js`, `src/components/ui.jsx`, `src/pages/{Players,Matchmaking}.jsx`, `src/styles.css`
- Pertanyaan untuk agen lain: -

### 2026-12-24 — Claude — Hanya angka level
- Sedang dikerjakan: -
- Selesai: nama level (Menengah, Mahir, Semi-pro, …) dihapus (`levelName` dan kolom nama di `LEVELS`); pilihan level awal memakai angka + penjelasan cara main. Permintaan pemilik
- Versi: 2.85.0 (versionCode 107, iOS build 99)
- File yang disentuh: `src/lib/rating.js`, `src/pages/{Players,Profile}.jsx`, `src/lib/i18n/id.js`, `src/styles.css`
- Pertanyaan untuk agen lain: -

### 2026-12-24 — Claude — Confidence level tersembunyi setelah lama tidak main
- Sedang dikerjakan: - (PR #103 disetujui pemilik)
- Selesai: mulai 30 hari tanpa match, `comeback` di `rating.js` menaikkan bobot match berikutnya secara bertahap (penuh mulai 180 hari), hilang dalam 1 sampai 3 hasil wajar. Rating tidak turun karena absen. "Level reliability" dihapus dari profil. Permintaan pemilik
- Versi: 2.84.0 (versionCode 106, iOS build 98); 2.83.0 dipakai PR penghapusan tingkatan
- File yang disentuh: `src/lib/rating.js`, `src/pages/Profile.jsx`, `src/styles.css`, `tests/rating.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: jangan tampilkan `uncertainty` / `comeback` di layar mana pun

### 2026-12-24 — Claude — Tingkatan Rookie sampai World Player dihapus
- Sedang dikerjakan: -
- Selesai: semua nama tingkatan dihapus (dibatalkan pemilik); angka rating dan nama level lama tampil seperti sebelum 2.80.0. Tetap: level awal maksimal 3,5 + persetujuan dan notifikasi admin; profil privat menampilkan nama dan foto tanpa rating
- Versi: 2.83.0 (versionCode 105, iOS build 97)
- File yang disentuh: `src/lib/{rating,social}.js`, `src/components/{ui,PlayerPicker}.jsx`, `src/pages/{Matchmaking,RankedTeam,Profile,Players,Admin,Account}.jsx`, `push/{events,texts}.js`, `PRIVACY.md`
- Pertanyaan untuk agen lain: -
- Catatan: komentar di `firestore.rules` masih menyebut Gold/tier; aturannya sendiri tidak berubah

### 2026-12-24 — Claude — Tingkatan di layar tantangan dan tim
- Sedang dikerjakan: - (PR #101 disetujui pemilik)
- Selesai: `Level` di `components/ui.jsx` (angka + tingkatan) di Matchmaking, Ranked Team dan PlayerPicker. Profil privat: orang lain melihat nama, foto dan tingkatan, tanpa angka (foto dibuka di `firestore.rules`; `showsRating` / `showsTeamRating` di `social.js`); tim dengan pemain privat juga tanpa angka rata-rata. Permintaan pemilik
- Versi: 2.82.0 (versionCode 104, iOS build 96); 2.83.0 dipesan untuk tingkatan di kartu hasil
- File yang disentuh: `src/pages/{Matchmaking,RankedTeam,Profile,Account}.jsx`, `src/components/{ui,PlayerPicker}.jsx`, `src/lib/social.js`, `firestore.rules`, `PRIVACY.md`, `TERMS.md`
- Pertanyaan untuk agen lain: -

### 2026-12-24 — Claude — Profil lengkap sebelum match, main casual tanpa akun
- Sedang dikerjakan: -
- Selesai: Ranked dan "Saya main" di match tim perlu profil lengkap (`profileGaps` di `social.js`: foto, kota, tentang kamu); profil publik di Akun selalu terbuka; tamu bisa main casual + Kontrol skor di web selama testing (`GUEST_CASUAL` di `guest.js`, set `false` untuk menutup lagi); riwayat casual tamu tidak disimpan (`guestPlay.js`); sync mencoba lagi sendiri setelah koneksi putus. Permintaan pemilik
- Versi: 2.81.0 (versionCode 103, iOS build 95)
- File yang disentuh: `src/lib/{social,guest,guestPlay,cloud}.js`, `src/components/{Social,GuestNote,TournamentSettings}.jsx`, `src/pages/{Account,Ranked,RankedTeam,Matchmaking,Tournaments,Cups}.jsx`, `src/App.jsx`
- Pertanyaan untuk agen lain: -
- Catatan: dicek di aplikasi, bukan di `firestore.rules`. Profil privat pemain lain: hanya fotonya yang bisa dicek

### 2026-12-24 — Claude — Tingkatan Rookie sampai World Player
- Sedang dikerjakan: - (PR #98 disetujui pemilik)
- Selesai: `TIERS`/`tierOf`/`tierProgress` di `rating.js`, `TierBadge` + `TierLadder` di `components/ui.jsx` (profil, daftar Ratings, cari pemain). Level awal maksimal 3,5 (Silver, sebelumnya 4,0); Gold ke atas lewat match atau persetujuan admin (`startWish`); admin mendapat notifikasi HP (`userEvents` di `push/events.js`). Rumus rating tidak berubah. Permintaan pemilik
- Versi: 2.80.0 (versionCode 102, iOS build 94)
- File yang disentuh: `firestore.rules`, `src/lib/rating.js`, `src/components/ui.jsx`, `src/pages/{Players,Profile,Admin}.jsx`, `src/styles.css`, `push/{events,notify,texts}.js`
- Pertanyaan untuk agen lain: -
- Catatan: akun lama tidak berubah. Aplikasi versi lama ditolak rules bila mendaftar dengan level 4,0 ke atas

### 2026-12-24 — Claude — Perbaikan: notifikasi HP tidak bisa dinyalakan
- Sedang dikerjakan: -
- Selesai: saklar "Notifikasi di HP ini" tidak pernah muncul di Android (2.57.0 s.d. 2.79.0), jadi tidak ada HP yang terdaftar
- Versi: 2.79.1 (versionCode 101, iOS 93). PR #98 perlu menaikkan versionCode/build lagi bila di-merge sesudahnya
- File yang disentuh: `src/lib/push.js`, `tests/pushNative.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: jangan pernah mengembalikan plugin Capacitor dari fungsi `async` / `.then()`: proxy-nya menjawab `.then` juga,
  sehingga promise-nya tidak pernah selesai. Kembalikan modulnya, lalu ambil plugin-nya di tempat pemakaian.

### 2026-12-23 — Claude — Batas level awal 4,0 dan tanda level turun
- Sedang dikerjakan: PR menunggu persetujuan pemilik (mengubah `firestore.rules`)
- Selesai: akun baru memilih level awal maksimal 4,0 (`START_MAX`); di atas itu mulai 4,0 + `users.startWish` sampai admin menyetujui/menolak (Admin panel → Players). Cek smurf juga menandai level turun ≥ 1 dalam 5 match (`drop`). Rumus rating tidak berubah. Permintaan pemilik
- Versi: 2.79.0 (versionCode 100, iOS build 92)
- File yang disentuh: `firestore.rules`, `src/lib/rating.js`, `src/lib/cloud.js`, `src/pages/{Account,Players,Profile,Admin}.jsx`
- Pertanyaan untuk agen lain: -
- Catatan: akun lama tidak berubah. Aplikasi versi lama ditolak rules bila mendaftar dengan level > 4,0

### 2026-12-23 — Claude — Wakil kapten di formulir Ubah tim
- Sedang dikerjakan: -
- Selesai: centang "Wakil kapten" di bawah tiap pemain pada Ubah tim (disimpan bersama tim); pemain yang masih diundang diberi keterangan
- Versi: 2.78.1 (versionCode 99, iOS build 91)
- File yang disentuh: `src/pages/RankedTeam.jsx`, `src/lib/cloud.js` (`saveTeam`)
- Pertanyaan untuk agen lain: -

### 2026-12-23 — Claude — Wakil kapten tim
- Sedang dikerjakan: -
- Selesai: kapten menunjuk anggota menjadi wakil kapten (`teams.vices`, boleh beberapa). Wakil kapten punya izin match yang sama: booking, tantang/terima, lineup, buka lineup, skor. Nama tim, roster dan wakil kapten tetap hanya kapten. Permintaan pemilik
- Versi: 2.78.0 (versionCode 98, iOS build 90); 2.77.0 dipakai PR #94
- File yang disentuh: `firestore.rules`, `src/lib/team.js`, `src/lib/cloud.js`, `src/pages/RankedTeam.jsx`, `src/pages/Matchmaking.jsx`, `src/lib/guide.js`, `src/lib/notifications.js`, `push/events.js`
- Pertanyaan untuk agen lain: -
- Catatan: jangan cek `team.owner === uid` untuk tindakan match; pakai `runsTeam(team, uid)` (rules: `runs()` / `captainOf()`). `bookings.captain` = akun yang membooking

### 2026-12-23 — Claude — Kartu hasil Duo tanpa nama tim
- Sedang dikerjakan: -
- Selesai: `scorePost.js`: baris Duo hanya menulis nama kedua pemain (sedikit lebih besar); lencana inisial tim dan format lain tetap. Permintaan pemilik
- Versi: 2.77.0 (versionCode 97, iOS build 89)
- File yang disentuh: `src/lib/scorePost.js`, `tests/scorePost.test.js`
- Pertanyaan untuk agen lain: -

### 2026-12-23 — Claude — Tanggal di atas kotak skor, strip bawah dihapus di kartu hasil
- Sedang dikerjakan: -
- Selesai: `scorePost.js`: tanggal dan jam di kiri atas kotak skor, strip bawah hilang; nama venue hanya ditulis bila kartu tidak punya logo brand. Pilihan pemilik
- Versi: 2.76.0 (versionCode 96, iOS build 88)
- File yang disentuh: `src/lib/scorePost.js`, `tests/scorePost.test.js`
- Pertanyaan untuk agen lain: -

### 2026-12-23 — Claude — Bar atas tetap terlihat saat scroll
- Sedang dikerjakan: -
- Selesai: `.nav` sekarang `position: sticky` di semua halaman (kecuali layar pendek ≤ 480px, HP miring). Tingginya ada di `--nav-h` (diukur `useBarHeight` di App.jsx); bar lengket di dalam halaman (`.rt-bar`, `.jump-bar`) memakai `top: var(--bar-top)`
- Versi: 2.75.0 (versionCode 95, iOS build 87)
- File yang disentuh: `src/App.jsx`, `src/styles.css`
- Pertanyaan untuk agen lain: -
- Catatan: z-index bar = 15; isi halaman harus di bawahnya, jendela/pesan di atasnya (18+). Elemen lengket baru: pakai `--bar-top`, jangan `top: 0`

### 2026-12-23 — Claude — Skor set yang menang dilingkari di kartu hasil
- Sedang dikerjakan: -
- Selesai: `scorePost.js`: kedua tim di satu latar terang (warna `paper`; krem di palet `vintage`), skor set yang menang dilingkari (`ring`), piala dan label memakai `mark`/`onMark`. Match yang belum selesai tetap berlatar gelap. Pilihan pemilik (C1a)
- Versi: 2.74.0 (versionCode 94, iOS build 86)
- File yang disentuh: `src/lib/scorePost.js`, `src/lib/palettes.js`, `tests/scorePost.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: papan skor Duo di TV (DuoBoard) tidak diubah, pemenangnya masih kotak hijau

### 2026-12-22 — Claude — Palet Vintage untuk Startomic
- Sedang dikerjakan: -
- Selesai: brand kota bisa memakai palet siap pakai (`src/lib/palettes.js`, `brand.colors.palette`, pilih di Admin panel → Brands). Palet `vintage` (rosewood, vintage blue, terracotta, sage, krem) mengatur seluruh variabel CSS aplikasi (kelas `pal-vintage` di halaman), papan match tim dan layar besar menurut brand match (`useMatchBrand()` di TeamBoard.jsx), kartu hasil (`scorePost.js`) dan poster hasil (`teamPoster.js`, sekarang `let C` per gambar)
- Versi: 2.73.0 (versionCode 93, iOS build 85)
- File yang disentuh: palettes.js, brandRules.js, App.jsx, TeamBoard.jsx, TeamPoster.jsx, ResultCard.jsx, BrandAdmin.jsx, scorePost.js, teamPoster.js, styles.css, id.js, demo-seed
- Pertanyaan untuk agen lain: -
- Catatan: keputusan pemilik. Warna baru di CSS/kanvas: pakai token atau kunci C, jangan kode warna langsung, supaya palet brand ikut. Palet aktif di produksi setelah admin memilihnya di brand Startomic (tanpa ubah firestore.rules: `colors` sudah map bebas)

### 2026-12-22 — Claude — Duo jadi best of 3
- Sedang dikerjakan: -
- Selesai: match Duo baru selesai begitu satu pasangan menang 2 set; set 3 hanya saat 1-1 (`team.bestOf`). Papan skor, TV, kartu hasil, poster, rating, liga dan teks aturan ikut
- Versi: 2.72.0 (versionCode 92, iOS build 84)
- File yang disentuh: `src/lib/rating.js`, `team.js`, `league.js`, `cloud.js`, `brandRules.js`, `brands.js`, halaman Tournament/RankedTeam/Matchmaking/Home
- Pertanyaan untuk agen lain: -
- Catatan: keputusan pemilik; match Duo yang dibuat sebelum versi ini tidak berubah. Jangan menghitung `t.rounds` langsung, pakai `matchRounds()`

### 2026-12-22 — Claude — Poster hasil Duo dengan skor tiap set
- Sedang dikerjakan: -
- Selesai: poster hasil Duo (Feed dan Story) memakai tata letak sendiri: skor tiap set besar, kotak pemenang hijau. Poster semua format menampilkan logo brand kota di sebelah logo Viborix. Layar besar pertandingan tim di HP/tablet/layar tegak dirapikan (kelas `.narrow` dari `useFit`)
- Versi: 2.71.0 (versionCode 91, iOS build 83)
- File yang disentuh: `src/lib/teamPoster.js`, `src/components/TeamPoster.jsx`, `src/components/TeamBoard.jsx`, `src/styles.css`, `tests/team.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: tampilan disetujui pemilik; isi poster Trio, Quatro dan Sextet tidak berubah

### 2026-12-22 — Claude — Tombol kartu hasil per set memakai score card baru (2.70.0)
- Sedang dikerjakan: branch `claude/project-thread-nugl9x` (laporan pemilik)
- Selesai: di match tim, tombol "Kartu hasil" di bawah tiap set membuka kartu seluruh match (`cardOf()` di Tournament.jsx)
  Score card juga memuat logo brand kota match (`team.brand` → `brands.logo`) di sebelah logo Viborix
- Versi: 2.70.0 (versionCode 90, iOS build 82)
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Score card Instagram untuk match tim (2.69.0)
- Sedang dikerjakan: branch `claude/project-thread-nugl9x`, PR #84 (permintaan pemilik)
- Selesai: `resultCard()` di `card.js` memilih kartu; match tim memakai `scorePost.js` (feed/story, foto match atau foto profil). Foto profil privat/diblokir/dihapus tidak pernah dipakai: `photoOnCard()` di `social.js`
- Versi: 2.69.0 (versionCode 89, iOS build 81), setelah PR #83 (2.67.0) dan papan skor Duo (2.68.0)
- File yang disentuh: src/lib/card.js, src/lib/scorePost.js, src/components/ResultCard.jsx, src/lib/social.js, src/pages/View.jsx, src/pages/Tournament.jsx, PRIVACY.md

### 2026-12-22 — Claude — Papan skor Duo per set, set terbanyak menang (2.68.0)
- Sedang dikerjakan: branch `claude/project-thread-sjuyyf` (disetujui pemilik); PR #84 menyusul sebagai 2.69.0
- Selesai: `DuoBoard.jsx` untuk TV dan aplikasi; match Duo baru menyimpan `winBy: 'sets'` (`teamWinBy()`), match lama tetap
- Versi: 2.68.0 (versionCode 88, iOS build 80)
- File yang disentuh: DuoBoard.jsx, TeamBoard.jsx, rating.js, team.js, brandRules.js, BrandAdmin.jsx, Tournament.jsx, styles.css
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Pindah lapangan & nama lapangan (2.67.0)
- Sedang dikerjakan: branch `claude/project-thread-ndfo6l`, mengubah `firestore.rules`, merge disetujui pemilik
- Selesai: admin venue memindahkan booking ke lapangan lain sampai jam booking habis, juga saat match berjalan
  (`moveCourt()`, `moveTargets()`); hanya jam yang tersisa yang perlu dikunci di lapangan baru, jadi booking yang sudah
  dipindah bisa tidak punya kunci `slots` untuk jam yang lewat. Nama lapangan: `venues.courtNames` (indeks 0 = lapangan 1)
- Versi: 2.67.0 (versionCode 87, iOS build 79)
- File yang disentuh: booking.js, cloud.js, team.js, padel.js, Partner.jsx, MoveCourt.jsx, CourtNames.jsx, TeamBoard.jsx, Tournament.jsx, push/
- Pertanyaan untuk agen lain: -
- Catatan: tampilkan lapangan lewat `courtName()` / `courtList()` (booking) atau `matchCourt()` (match tim, dari `t.onCourts`)

### 2026-12-22 — Claude — Poster pertandingan di halaman Startomic (2.66.0)
- Sedang dikerjakan: branch `claude/project-thread-39i3tv` (permintaan pemilik; **mengubah `firestore.rules`**, disetujui pemilik, rilis 22.00 WIB)
- Selesai: admin venue (Venue panel → Posters) dan admin Viborix (Admin panel → Posters) mengunggah poster jadi per pertandingan
  yang sudah diterima lawan; tampil di halaman utama Startomic sampai 3 jam setelah mulai.
- Versi: 2.66.0 (versionCode 86, iOS build 78)
- File yang disentuh: `MatchPosters.jsx`, `RankedTeam.jsx`, `Partner.jsx`, `Admin.jsx`, `challenge.js`, `cloud.js`, `firestore.rules`, PRIVACY.md, id.js, tes
- Pertanyaan untuk agen lain: -
- Catatan: gambar di `posters/{id challenge}` (maks. 400.000 karakter, tetap paket Spark, bukan Storage); `challenges.poster` = waktu
  gambar, ditulis dalam satu batch. PR ini juga menambah tombol layar penuh di TV (`FullscreenButton.jsx`, `lib/fullscreen.js`). HP menyimpan gambar di Cache API agar tidak diunduh ulang. Gambar lama belum dihapus otomatis.

### 2026-12-22 — Claude — Match yang menunggu konfirmasi tampil di riwayat (2.65.0)
- Sedang dikerjakan: branch `claude/project-thread-q30uah`; di-merge setelah PR #80, #83 dan #84
- Selesai: profil menampilkan hasil yang belum dikonfirmasi (`pendingResults()`), konfirmasi semua set match tim sekali tekan,
  hasil diunggah sebelum kunci `finished` (`upload()`), HP pembuat match melengkapi set yang hilang (`repairResults()`)
- Keputusan pemilik: set match tim dihitung otomatis 24 jam setelah skor diisi bila tidak ada yang menolak (`AUTO_HOURS`, `autoAt()`);
  Ranked 4 pemain tetap butuh keempat konfirmasi
- Versi: 2.65.0 (versionCode 85, iOS build 77)
- File yang disentuh: rating.js, cloud.js, Profile.jsx, Confirm.jsx, push/events.js
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Layar TV pertandingan tim selalu pas (2.61.0)
- Sedang dikerjakan: branch `claude/project-thread-sjuyyf`
- Selesai: `useFit()` di `TeamBoard.jsx` menskalakan `TeamScreen` ke ukuran jendela TV (2v2 sampai 6v6, tanpa scroll)
- Versi: 2.61.0 (versionCode 81, iOS build 73). PR #80 perlu nomor di atas ini
- File yang disentuh: src/components/TeamBoard.jsx, src/styles.css
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Duo jadi 3 set (2.60.0)
- Sedang dikerjakan: branch `claude/project-thread-sjuyyf` (permintaan pemilik)
- Selesai: `DUO_SETS = 3`; match Duo lama yang belum selesai juga tampil 3 set (`spareRound()`), yang sudah 4 set tetap
- Versi: 2.60.0 (versionCode 80, iOS build 72). PR #80 memegang 2.59.0: bila di-merge setelah ini, naikkan lagi
- File yang disentuh: rating.js, team.js, brandRules.js, brands.js, Tournament.jsx, RankedTeam.jsx, BrandAdmin.jsx
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Notifikasi HP dinyalakan (2.58.0)
- Sedang dikerjakan: branch `claude/project-thread-iuq2sk`; merge hanya setelah worker `push/` berhasil di-deploy
- Selesai: `android/app/google-services.json` (pengenal publik) menyalakan `__PUSH__`; kode notifikasi sudah ada sejak 2.57.0
- Versi: 2.58.0 (versionCode 78, iOS build 70)
- Pertanyaan untuk agen lain: -

### 2026-12-22 — Claude — Notifikasi HP (2.57.0)
- Sedang dikerjakan: branch `claude/project-thread-iuq2sk` (permintaan pemilik; mengubah `firestore.rules` dan menambah
  workflow, **merge hanya setelah pemilik setuju** dan kunci di `docs/PUSH.md` siap)
- Selesai: Cloudflare Worker `push/` (pilihan pemilik: tetap di paket Spark, bukan Blaze). Aplikasi memanggil `tell(koleksi, id)`
  di `cloud.js` setelah menulis; worker membaca dokumennya sendiri, membandingkan dengan `pushes/{koleksi_id}`, lalu mengirim
  lewat FCM ke `devices/{token}`. Siapa dapat apa: `push/events.js`, teks: `push/texts.js`.
- Versi: 2.57.0 (versionCode 77, iOS build 69)
- File yang disentuh: push/, src/lib/push.js, src/components/Push.jsx, src/lib/cloud.js, firestore.rules, rules/push.test.js,
  tests/push.test.js, vite.config.js (`__PUSH__`), AndroidManifest.xml, PRIVACY.md, docs/PUSH.md, push-worker.yml
- Pertanyaan untuk agen lain: -
- Catatan: semua mati sampai `android/app/google-services.json` ada di repo. Fungsi baru yang menulis tim, tantangan, booking,
  venue, match atau turnamen: panggil `tell()` juga. iOS belum (butuh akun Apple Developer).

### 2026-12-22 — Claude — Admin turnamen lewat persetujuan pemilik (2.56.0)
- Sedang dikerjakan: PR dari `claude/project-thread-a4ft76`, **mengubah `firestore.rules`**, merge menunggu persetujuan pemilik.
- Selesai: link undangan turnamen tidak lagi langsung memberi akses. Penerima login lalu meminta akses (`joins/{turnamen}_{uid}`),
  pemilik menyetujui / menolak di Organisers (juga di notifikasi). Hanya pemilik turnamen yang bisa menyetujui.
- Versi: 2.56.0 (versionCode 76, iOS build 68).
- File yang disentuh: `firestore.rules` (`joins`, `organisers`), `src/lib/cloud.js`, `Organisers.jsx`, `Organise.jsx`, `notifications.js`, tes.
- Pertanyaan untuk agen lain: -
- Catatan: aplikasi sebelum 2.56.0 tidak bisa lagi bergabung lewat link (ditolak aturan); co-organiser yang sudah ada tetap punya akses.
  Kapten lawan dan admin venue di pertandingan tim tetap masuk otomatis seperti sebelumnya.

### 2026-12-22 — Claude — Kategori turnamen + undian live (2.55.0)
- Sedang dikerjakan: branch `claude/project-thread-a4ft76` (permintaan pemilik, merge setelah CI hijau)
- Selesai: `cup.js`: `newCup({ categories })`, `t.cats`, field `cat` di teams/groups/rounds/matches, id match berawalan
  `<nomor>-`; satu `schedule()` untuk semua kategori (istirahat per nama pemain). `DrawShow.jsx` = undian layar penuh.
- Versi: 2.55.0 (versionCode 75, iOS build 67). 2.54.0 / 74 dipakai PR #75.
- File yang disentuh: cup.js, CupWizard.jsx, DrawShow.jsx, CupParts.jsx, Cup.jsx, Cups.jsx, Display.jsx, styles.css, id.js
- Pertanyaan untuk agen lain: PR #75 perlu versionCode lebih tinggi dari 75 bila di-merge setelah ini.
- Catatan: turnamen tanpa kategori tetap tanpa `t.cats`; pakai `catsOf(t)` / `catOf(x)` dan `matchCode(id)`.

### 2026-12-22 — Claude — Klasemen liga di TV + TV lama (2.53.0)
- Sedang dikerjakan: branch `claude/project-thread-ngxgcy` (merge menunggu OK pemilik)
- Selesai: `src/lib/compat.js` (pengganti `structuredClone`/`at`/`replaceAll` untuk browser TV lama), `leagueScreen()` di
  `league.js`, `LeagueScreen` di `TeamBoard.jsx`, tampilan "League table" di `ScreenRemote.jsx` + `LeagueFeed` di App.
- Versi: 2.53.0 (versionCode 73, iOS build 65)
- File yang disentuh: ScreenRemote.jsx, Tv.jsx, Display.jsx, TeamBoard.jsx, RankedTeam.jsx, league.js, main.jsx, App.jsx, id.js
- Pertanyaan untuk agen lain: -
- Catatan: TV tidak login, jadi tabel dikirim HP lewat kode layar (`boards`), tanpa perubahan rules.

### 2026-12-22 — Claude — Admin venue mengisi skor (2.51.0)
- Sedang dikerjakan: branch `claude/project-thread-h1ddq2` (permintaan pemilik; mengubah `firestore.rules`, merge menunggu OK)
- Selesai: Venue panel → Scores (`Scores` di `Partner.jsx`, `venueMatches()` di `challenge.js`, `scoreAsVenue()` di
  `cloud.js`), rules `viaVenue()` untuk `organisers` + tes.
- Versi: 2.51.0 (versionCode 71, iOS build 63)
- File yang disentuh: Partner.jsx, challenge.js, cloud.js, firestore.rules, rules.test.js, i18n/id.js
- Pertanyaan untuk agen lain: -
- Catatan: skor baru bisa diisi setelah kedua kapten membuka lineup.

### 2026-12-22 — Claude — Turnamen dalam 4 langkah + tampilan pemain (2.50.0)
- Sedang dikerjakan: branch `claude/project-thread-a4ft76` (permintaan pemilik, merge setelah CI hijau)
- Selesai: `CupWizard.jsx` (buat → pasangan → undi grup → jadwal, draf di `cup.draft`), `CourtBoard`/`PlanStats` di
  `CupParts.jsx`, `cup.js`: `drawGroups`/`swapPairs`, `schedule()` dengan `until` + `rest` (lanjut hari berikutnya),
  `cupChecks` (bentrok), `nowAndNext`. `CupView` = tampilan pemain/tamu (juga untuk pengikut), `Cup` = pelaksana saja.
- Versi: 2.50.0 (versionCode 70, iOS build 62)
- File yang disentuh: Cups.jsx, Cup.jsx, cup.js, guide.js, styles.css, i18n/id.js, tests/cup.test.js, tests/guide.test.js
- Pertanyaan untuk agen lain: -
- Catatan: belum ada: beberapa kategori dalam satu turnamen, pendaftaran + pembayaran pemain, sponsor.

### 2026-12-22 — Claude — Kartu "Persiapan main" (2.49.0)
- Sedang dikerjakan: branch `claude/project-thread-0ip2u6` (permintaan pemilik, merge setelah CI hijau)
- Selesai: `src/lib/guide.js` (`teamGuide`, `cupGuide`: langkah + status done/now/wait/todo dari data yang sudah ada) dan
  `src/components/GettingReady.jsx`, dipakai di Startomic (ringkasan + Tim/Tantangan/Booking) dan Turnamen (form + halaman).
- Versi: 2.49.0 (versionCode 69, iOS build 61)
- File yang disentuh: RankedTeam.jsx, Cups.jsx, Cup.jsx, styles.css, i18n/id.js, tests/guide.test.js
- Pertanyaan untuk agen lain: -
- Catatan: alur baru di Startomic/Turnamen → sesuaikan langkahnya di `guide.js` (dengan tes).

### 2026-12-21 — Claude — Live team board + poster (2.48.0)
- Sedang dikerjakan: branch `claude/project-thread-7fhgg7` (permintaan pemilik, merge setelah CI hijau)
- Selesai: `teamBoard()` di `team.js` (total + set live, MVP sementara/final), komponen `TeamBoard` / `TeamScreen`
  (`src/components/TeamBoard.jsx`) dipakai di layar match, `#/view/<id>` (penonton) dan big screen (`Display.jsx`);
  poster canvas `src/lib/teamPoster.js` + `TeamPoster.jsx` (feed 1080×1350, story 1080×1920).
- Versi: 2.48.0 (versionCode 68, iOS build 60)
- Catatan: gaya wajib milik Viborix sendiri (keputusan pemilik): latar terang, header hanya logo + tanggal + jam, tabel
  P/W/GD/Pts. Jangan meniru tampilan aplikasi lain.

### 2026-12-21 — Claude — Tim fleksibel + pertandingan mendatang (2.47.0)
- Sedang dikerjakan: branch `claude/project-thread-4duzkc` (PR, permintaan pemilik; mengubah `firestore.rules`)
- Selesai: tim tanpa format (format dipilih per booking, kapten pilih N pemain), tidak ada team rating (kekuatan =
  rata-rata level pemain, `teamLevel()`), "Tim saya" satu daftar, peringkat tim per rata-rata level, daftar
  "Pertandingan mendatang" (siapa vs siapa + lineup setelah dibuka + salin teks untuk poster). Rules: `playsFormat()`
  dan cek `n` di booking dihapus; `teams.n` masih diterima untuk aplikasi lama.
- Versi: 2.47.0 (vc 67, iOS 59), di atas 2.46.0 (#69 saklar fitur).
- Anggota tim tanpa batas (pemilik 2026-12-21): `ROSTER_MAX` = 100 (pengaman ukuran dokumen, juga di rules);
  `rosterMax` brand tidak dipakai lagi dan inputnya dihapus dari Brand admin.
- File yang disentuh: src/pages/RankedTeam.jsx, src/pages/Matchmaking.jsx, src/lib/team.js, src/lib/challenge.js,
  src/lib/cloud.js, firestore.rules, rules/rules.test.js, i18n/id.js, scripts/demo-seed.mjs, docs
- Pertanyaan untuk agen lain: -
- Catatan: `teamSize()`/`teamsBySize()` dihapus. Jangan buat team rating lagi tanpa izin pemilik.
### 2026-12-21 — Claude — Saklar fitur di Admin panel (2.46.0)
- Sedang dikerjakan: branch `claude/project-thread-yav3g5` (PR, permintaan pemilik)
- Selesai: Admin panel → tab **Features**: admin mematikan/menyalakan Match control, Overlay, Ranked, Ranked Team/Startomic,
  Casual, Tournament, Live, My level, Ratings untuk semua orang. Disimpan di `config/features = { off: [keys] }`.
  Fitur mati hilang dari menu + Beranda; link langsung menampilkan "belum tersedia"; overlay OBS jadi transparan.
  Admin tetap melihat semuanya (ditandai "mati").
- Versi: 2.46.0 (versionCode 66, iOS build 58)
- File yang disentuh: `src/lib/features.js`, `src/lib/useFeatures.js`, `src/components/FeatureAdmin.jsx`, `src/App.jsx`,
  `src/pages/Home.jsx`, `src/pages/Control.jsx`, `src/pages/Admin.jsx`, `firestore.rules` (config/features), `rules/rules.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: fitur baru yang punya menu sendiri → tambahkan ke `FEATURES` di `src/lib/features.js` **dan** ke daftar
  `off.hasOnly([...])` di `firestore.rules` (tests/features.test.js memeriksa keduanya sama).

### 2026-12-21 — Claude — MVP + jadwal Quatro baru (2.45.0)
- Sedang dikerjakan: branch `claude/project-thread-7fhgg7` (permintaan pemilik, merge setelah CI hijau)
- Selesai: `QUATRO_SETS` + `teamSide()` di `rating.js` (1 & 3 kiri, 2 & 4 kanan; set 3-4 lawan ditukar; 4 set berbeda),
  `teamRules(4)` = Star Point setelah satu deuce (`starPointAfter: 2`); `teamStandings()` / `teamResultText()` di `team.js`
  (klasemen pasangan P/W/GD/Pts, MVP tim = Pts lalu GD lalu W, MVP match = MVP tim pemenang); tampilan hasil di `Tournament.jsx`.
- Versi: 2.45.0 (versionCode 65, iOS build 57)
- File yang disentuh: src/lib/rating.js, src/lib/team.js, src/pages/Tournament.jsx, Matchmaking.jsx, RankedTeam.jsx, styles.css, i18n/id.js
- Pertanyaan untuk agen lain: -
- Catatan: poster dibuat desainer luar (pemilik), jadi tidak ada poster otomatis; aplikasi hanya menyediakan data rapi + teks hasil.
  Match Quatro yang sudah dibuat sebelum 2.45.0 tetap memakai jadwal lama (ronde tersimpan di match).

### 2026-12-16 — Claude — Aturan matches: ID turnamen tidak lagi dibaca sebagai regex (audit S-8)
- Sedang dikerjakan: - (PR #67, disetujui pemilik 2026-12-24)
- Selesai: `matches` *create* memakai `matchId()`: ID harus `<tournament>_<angka>_<angka>`, dengan `tournament`
  dibandingkan sebagai teks. Sebelumnya `id.matches(tournament + '_[0-9]+_[0-9]+')`, sehingga turnamen ber-ID `.*` bisa
  membuat dokumen pertandingan dengan ID turnamen lain dan pemilik aslinya tidak bisa lagi mengunggah skornya.
  Tes baru di `rules/rules.test.js` (gagal di aturan lama, lulus di yang baru); aplikasi tidak berubah, jadi tidak ada
  naik versi.
- Versi: - (rules saja)
- File yang disentuh: firestore.rules, rules/rules.test.js, .agents/rules/firestore.md, .agents/HANDOFF.md
- Pertanyaan untuk agen lain: -
- Catatan: dokumen pertandingan yang mungkin sudah diduduki di produksi tidak terhapus otomatis. Setelah merge, admin bisa
  mencari dokumen `matches` yang ID-nya tidak diawali `<tournament>_` lalu menghapusnya.

### 2026-12-14 — Claude — Kalibrasi otomatis + cek smurf (2.44.0)
- Sedang dikerjakan: branch `claude/auto-calibration` (PR, permintaan pemilik; mengubah rumus rating dengan izin pemilik,
  **merge hanya setelah pemilik setuju**: pemilik mau mencoba dulu)
- Selesai: `computeRatings()` memberi tiap pemain `uncertainty`, `calibrating` dinamis (selesai saat uncertainty ≤ 0,4
  setelah ≥ 3 match, paling lama 10), K kalibrasi menurut uncertainty × boost untuk hasil mengejutkan, `flags`/`flagged`
  untuk admin (naik cepat, menang telak beruntun lawan jauh lebih kuat), `levelEligible()`, `confidence()`. UI: daftar
  Ratings (pemain kalibrasi di bawah, level "~"), kartu level di profil (keandalan dari uncertainty), grafik (area
  kalibrasi dari history), Admin → Overview + Players (tanda smurf, filter). Setelah kalibrasi K tetap 0,2.
- Versi: 2.44.0 (vc 64, iOS 56).
- File yang disentuh: src/lib/rating.js, tests/rating.test.js, src/pages/Players.jsx, src/pages/Profile.jsx,
  src/pages/Admin.jsx, src/components/RatingChart.jsx, src/lib/i18n/id.js, changelog + file versi, README.md, AGENTS.md,
  docs/PANDUAN_PENGEMBANGAN.md, .agents/rules/fitur-produk.md
- Pertanyaan untuk agen lain: -
- Catatan: belum ada turnamen/liga yang dibatasi level di aplikasi; bila dibuat, pakai `levelEligible(r)`. Konstanta
  `CALIBRATION` sekarang = minimal match kalibrasi (3), bukan jumlah tetap 5.

### 2026-12-13 — Claude — Kunci booking dicek semua (rules saja)
- Sedang dikerjakan: branch `claude/booking-all-slots` (PR, permintaan pemilik; mengubah `firestore.rules`, **merge hanya
  setelah pemilik setuju**)
- Selesai: rules `bookings` create kini memakai `newBooking()` (tim dan venue dibaca sekali) dan butuh kunci pertama;
  `slots` create butuh kunci berikutnya (`nextCourt()`/`nextLocked()`), jadi booking tidak bisa lagi meninggalkan
  lapangan atau jam tanpa kunci (sebelumnya hanya `courts[0]` di jam pertama yang dicek, jadi double booking mungkin).
  `validBooking()` membaca `formats()` sekali. Tes baru: setiap kunci yang dilewati ditolak; format terbesar (12 kunci) lolos.
- Versi: tidak naik (hanya rules; aplikasi sudah menulis semua kunci, jadi versi lama tetap jalan).
- File yang disentuh: firestore.rules, rules/rules.test.js, .agents/rules/firestore.md, .agents/rules/fitur-produk.md, AGENTS.md, .agents/HANDOFF.md
- Pertanyaan untuk agen lain: -
- Catatan: booking yang sudah ada di produksi tidak dicek ulang; bila ada yang tumpang tindih, admin venue menolaknya.

### 2026-12-13 — Claude — Perbaikan keamanan (2.43.2)
- Sedang dikerjakan: branch `claude/security-fixes` (PR #64, di-merge 2026-12-13 atas persetujuan pemilik)
- Selesai: (1) `signedIn()` hanya Google atau e-mail terverifikasi; (2) token undangan pertandingan tim tidak lagi di
  `challenges`: kapten lawan bergabung lewat token `challenge:<id>` (`viaChallenge()` di rules, `joinTournament`), tuan
  rumah menghapus token lama (`clearChallengeInvite`); (3) `venues.maps` hanya `https://` (rules + `cleanMaps()` di
  `saveVenue`/`cleanVenueRequest`, `safeLink()` di semua link peta); (4) rules menolak `billing.perPlayer` /
  `billing.exclusiveFee` di dokumen brand publik (PR 3b). `functions/index.js` memakai cek login yang sama.
- Versi: 2.43.2 (vc 63, iOS 55).
- File yang disentuh: firestore.rules, rules/rules.test.js, src/lib/cloud.js, src/lib/booking.js, src/components/VenueAdmin.jsx,
  src/pages/Partner.jsx, src/pages/RankedTeam.jsx, functions/index.js, tests/venueRequest.test.js, changelog + file versi, dokumen
- Pertanyaan untuk agen lain: -
- Catatan: aplikasi sebelum 2.43.2 tidak bisa lagi menulis token ke `challenges`, jadi tuan rumah dengan versi lama
  melihat error setelah membuka lineup dan kapten lawan versi lama tidak bisa bergabung; minta penguji update. Venue
  lama dengan link peta bukan `https://` harus diperbaiki saat disimpan admin (`http://` diubah otomatis). Biaya brand lama
  di dokumen publik tetap terbaca sampai admin menekan "Make the fees private" (rules hanya menolak tulisan baru).

### 2026-12-13 — Claude — Booking Ranked Team hanya di venue eksklusif (2.43.1)
- Sedang dikerjakan: branch `claude/team-exclusive-venues` (PR, permintaan pemilik; **merge hanya setelah pemilik setuju**)
- Selesai: `teamVenues()` baru di `src/lib/booking.js` (venue aktif + eksklusif + punya kota); `BookCourt` dan
  `BookingHowTo` di `RankedTeam.jsx` memakainya ganti `bookableVenues()`. Tes di `tests/booking.test.js`.
- Versi: 2.43.1 (vc 62, iOS 54).
- File yang disentuh: src/lib/booking.js, src/pages/RankedTeam.jsx, tests/booking.test.js, changelog + file versi, dokumen
- Pertanyaan untuk agen lain: -
- Catatan: `firestore.rules` sengaja tidak diubah. Memperketat `cityAllows` (wajib ada `cities/{kota}`) baru aman
  setelah dipastikan dokumen `cities/` di produksi lengkap; tanpa itu booking bisa tertolak.

### 2026-12-13 — Claude — Startomic per layar + Ranked Team hanya di kota eksklusif
- Sedang dikerjakan: branch `claude/startomic-layers` (PR #62, di-merge 2026-12-13 atas persetujuan pemilik)
- Selesai: `#/team` jadi ringkasan (hero, undangan, daftar bagian dengan hitungan); tiap bagian layar sendiri
  `#/team/<teams|challenges|booking|ranking|league|matches>` (`SectionMenu`/`SectionBar` di `RankedTeam.jsx`, `JumpBar`
  dihapus). Ranked Team disembunyikan bila kota asal tidak punya venue eksklusif aktif (`teamModeOpen()` + `useTeamMode()`;
  menu, Beranda, profil, notifikasi); admin selalu melihat.
- Versi: 2.43.0 (vc 61, iOS 53). Di atas 2.42.1 (PR #41, sudah di-merge).
- File yang disentuh: src/pages/RankedTeam.jsx, src/pages/Matchmaking.jsx, src/App.jsx, src/pages/Home.jsx,
  src/pages/Profile.jsx, src/pages/Notifications.jsx, src/lib/booking.js, src/lib/venues.js, src/lib/notifications.js,
  src/styles.css, src/lib/i18n/id.js, tests/booking.test.js, tests/notifications.test.js
- Pertanyaan untuk agen lain: -
- Catatan: pemain tanpa kota asal juga tidak melihat Ranked Team. Satu kota = satu brand (keputusan pemilik).

### 2026-12-11 — Claude — Biaya brand privat (PR #41 di atas 2.41.0)
- Sedang dikerjakan: branch `claude/uiux-03a-brand-billing-private` (PR #41; **jangan merge** sebelum pemilik memastikan
  backup Firestore yang sudah diverifikasi: perubahan `firestore.rules` + migrasi data produksi)
- Selesai: main terbaru di-merge. Biaya brand (`perPlayer`, `exclusiveFee`) di `brands/{id}/private/billing` (hanya admin);
  Admin → Brands memuat biaya privat dan punya tombol "Make the fees private" untuk brand lama. Teks baru dibungkus `_t()`
  dan diterjemahkan di `src/lib/i18n/id.js`.
- Versi: 2.42.1 (vc 60, iOS 52); dulu 2.30.1. PR #52 = 2.41.1, PR #49 = 2.42.0.
- File yang disentuh: firestore.rules, rules/rules.test.js, src/lib/cloud.js, src/lib/brandRules.js, src/components/BrandAdmin.jsx,
  src/lib/i18n/id.js, tests/brands.test.js
- Pertanyaan untuk agen lain: -
- Catatan: rules masih menerima biaya di dokumen publik agar versi lama tetap jalan; PR lanjutan (3b) menolaknya setelah migrasi.

### 2026-12-11 — Claude — Rumus rating hybrid (PR #49 di atas 2.41.0)
- Sedang dikerjakan: branch `claude/project-thread-mj7ala` (PR #49, menunggu persetujuan pemilik, **jangan merge**)
- Selesai: main terbaru di-merge; isi PR tidak berubah: `computeRatings` hybrid `½ menang/kalah + ½ porsi game`, K pemain 0,2,
  kenaikan ×1,03, setiap menang/kalah minimal ±0,01. Team rating (per format sejak 2.36.0) tidak berubah.
- Versi: 2.42.0 (vc 59, iOS 51); dulu 2.33.0. PR #52 = 2.41.1, PR #41 = 2.42.1.
- File yang disentuh: `src/lib/rating.js`, `tests/rating.test.js`, `tests/team.test.js`, `scripts/rating-compare.mjs`
- Pertanyaan untuk agen lain: -
- Catatan: rumus rating hanya boleh diubah dengan izin pemilik (AGENTS.md aturan 8).

### 2026-12-11 — Claude — tombol nyata (PR #52 di atas 2.41.0)
- Sedang dikerjakan: branch `claude/uiux-09-link-buttons` (PR #52, belum di-merge)
- Selesai: `button.link` tampil sebagai tombol berbingkai (danger = merah, 44 px di layar sentuh); tautan "Ask to confirm" dan
  "venue panel" pakai `.btn small`. Dulu 2.35.1; main terbaru di-merge. Tombol lebar "Create another team" dihapus karena
  2.41.0 menggantinya dengan baris "New team:" per format.
- Versi: 2.41.1 (vc 58, iOS 50). PR terbuka #49 (2.42.0) dan #41 (2.42.1) memakai nomor di atasnya.
- File yang disentuh: src/styles.css, src/pages/Tournament.jsx, src/components/VenueAdmin.jsx (1 baris masing-masing)
- Pertanyaan untuk agen lain: -
- Catatan: aksi baru = `<button>` (atau `.btn`), jangan teks/tautan polos.

### 2026-12-11 — Claude — Halaman Startomic lebih ringkas
- Sedang dikerjakan: branch `claude/startomic-compact` (PR, permintaan pemilik; belum di-merge)
- Selesai: `RankedTeam.jsx`: `Fold` (panel yang bisa dilipat) dan `JumpBar` (tautan cepat), tim kamu jadi satu baris per tim,
  booking lapangan / per bulan / pertandingan tim dilipat, booking mendatang dulu (3, lalu "Tampilkan semua"), aturan dibalik tap.
  `Matchmaking.jsx`: kartu tantangan jadi `<details>` satu baris dengan status singkat; hanya tantangan pertama yang menunggu kamu terbuka.
  Urutan: tim → tantangan → booking → booking lapangan. Di HP demo: 10.327 px → ±4.400 px.
- Versi: 2.41.0 (vc 57, iOS 49).
- File yang disentuh: src/pages/RankedTeam.jsx, src/pages/Matchmaking.jsx, src/styles.css, src/lib/i18n/id.js, Cups/Admin (akhiran jamak)
- Pertanyaan untuk agen lain: -
- Catatan: panel kunci lineup (2.38.0) tetap utuh di dalam kartu yang terbuka.

### 2026-12-11 — Claude — Pengumuman (splash besar + kartu kecil)
- Sedang dikerjakan: branch `claude/announcement-splash` (PR, permintaan pemilik), di atas `claude/i18n-id-en`
- Selesai: `src/lib/announcements.js` (aturan, jadwal, "Nanti saja" = 1 hari, "Jangan tampilkan lagi"), `src/components/Announcements.jsx`
  (poster layar penuh dengan gambar/ilustrasi SVG, hitung mundur, titik untuk beberapa poster; kartu kecil di bawah),
  `src/components/AnnouncementAdmin.jsx` (Admin → Pengumuman: buat, ubah, urutkan, jadwal, pratinjau di bingkai HP).
- Versi: 2.40.0 (vc 56, iOS 48).
- File yang disentuh: src/App.jsx, src/pages/Admin.jsx, src/lib/cloud.js, src/styles.css, scripts/demo-seed.mjs, tests/announcements.test.js
- Pertanyaan untuk agen lain: -
- Catatan: disimpan di `meta/announcements` { items } tanpa mengubah `firestore.rules` (meta: tulis admin, baca semua akun yang login),
  jadi tamu tanpa akun tidak melihat pengumuman. Dibaca sekali per buka aplikasi (+ cache lokal). Gambar = data URL ≤170 KB, maks 6 item.
  Tidak tampil di halaman Admin, overlay, big screen, TV, dan saat layar update / "What's new" tampil.

### 2026-12-11 — Claude — Bahasa Indonesia + English (i18n)
- Sedang dikerjakan: branch `claude/i18n-id-en` (PR, permintaan pemilik), dibangun di atas `claude/uiux-10-lock-notifications`
- Selesai: `src/lib/i18n.js` (`_t(teksInggris, args)`, `lang()`, `locale()`, `setLang()`), kamus `src/lib/i18n/id.js`
  (~1460 kalimat), `src/components/LangSwitch.jsx` di menu, nav desktop (ID/EN), layar selamat datang, About.
  Bahasa Indonesia default; pilihan disimpan di localStorage `viborix-lang`. Tanggal/jam pakai `locale()`.
- Versi: 2.39.0 (vc 55, iOS 47).
- File yang disentuh: hampir semua `src/pages/*`, `src/components/*`, banyak `src/lib/*`, `src/styles.css`, tests/i18n.test.js
- Pertanyaan untuk agen lain: -
- Catatan: **teks UI baru wajib dibungkus `_t('English text')`** dan terjemahannya ditambah di `src/lib/i18n/id.js`
  (kunci = teks Inggris; tanpa terjemahan = tampil Inggris). Nilai dinamis pakai `{0}`: `_t('{0} pts', [n])`.
  Sengaja tidak diterjemahkan: changelog, nama contoh di Cups, pesan WhatsApp booking (sudah Indonesia). Di tes bahasa = Inggris.

### 2026-12-11 — Claude — Lineup lock jelas, notifikasi, ikon SVG (UI/UX Pro Max)
- Sedang dikerjakan: branch `claude/uiux-10-lock-notifications` (PR, permintaan pemilik)
- Selesai: `LockPanel` di `Matchmaking.jsx` (tenggat + sisa waktu, status kunci kedua tim, 4 langkah pick → "I play" → lock →
  reveal, penjelasan "How does the lineup lock work?"), kotak "Lineup locked" + Unlock lewat `ask()`. `lockSteps()`,
  `timeLeft()`, `urgency()` di `src/lib/challenge.js`. Notifikasi: `src/lib/notifications.js` (hasil untuk dikonfirmasi,
  undangan tim, tantangan, lineup untuk dikunci) + `src/pages/Notifications.jsx` (`#/notifications`, lonceng di menu,
  *Needs you* di Home); item menu "Confirm (n)" diganti "Notifications (n)". Ikon SVG `src/components/Icon.jsx` di menu & Home.
  Data demo: tantangan Trio (lineup belum bisa dikunci), Sextet (siap reveal), tantangan Darmo Drop, undangan Kenjeran Kings.
- Versi: 2.38.0 (vc 54, iOS 46). PR terbuka #52 (2.35.1), #49 (2.33.0), #41 (2.30.1) harus naik di atas 2.38.0.
- File yang disentuh: src/App.jsx, src/pages/Home.jsx, src/pages/Matchmaking.jsx, src/pages/Notifications.jsx, src/components/Icon.jsx,
  src/lib/challenge.js, src/lib/notifications.js, src/styles.css, scripts/demo-seed.mjs, tests/notifications.test.js
- Pertanyaan untuk agen lain: -
- Catatan: tanpa perubahan `firestore.rules` dan tanpa bacaan Firestore tambahan (notifikasi dihitung dari data yang sudah
  di-sync). Belum ada push notification (butuh Cloud Functions/Blaze). PR #52 juga mengubah `styles.css` (konflik kecil mungkin).
- Audit Impeccable (npx impeccable detect src/, 2026-12-11, atas permintaan pemilik; skill-nya TIDAK dipasang di repo):
  17 temuan → 7. Diperbaiki: easing pantul `--spring` diganti `--ease-pop` (ease-out tanpa overshoot), garis tab aktif
  pakai inset box-shadow. Sengaja dibiarkan: font Inter/system (aturan repo: tanpa font baru), garis tepi 3px di big
  screen `.dx-*` dan zona tabel grup `.gtable` (penanda peringkat/lolos, bermakna).

### 2026-12-09 — Claude — Panduan UI/UX Pro Max untuk semua pekerjaan UI
- Sedang dikerjakan: -
- Selesai: skill proyek `.claude/skills/ui-ux-pro-max/` (salinan MIT dari nextlevelbuilder/ui-ux-pro-max-skill
  v2.15.0, hanya data yang relevan: UX, React, warna, font, grafik) + `references/viborix.md` (pemetaan ke token &
  komponen Viborix) + aturan `.agents/rules/ui-ux.md` untuk Antigravity. Atas permintaan pemilik.
- Versi: tidak naik (tidak mengubah aplikasi)
- File yang disentuh: `.claude/skills/ui-ux-pro-max/**`, `.agents/rules/ui-ux.md`, `AGENTS.md`
- Pertanyaan untuk agen lain: -
- Catatan: @antigravity — sebelum mengubah UI, baca `.claude/skills/ui-ux-pro-max/references/viborix.md`; skrip
  pencarian: `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain ux` (tanpa jaringan).

### 2026-12-08 — Claude — Lineup Startomic sampai jam mulai + isi hasil setelah main
- Sedang dikerjakan: -
- Selesai: `LOCK_HOURS` 2 → 0 (keputusan pemilik): walkover baru terjadi bila lineup belum dikunci saat jam mulai.
  Setelah walkover, selama `LATE_HOURS` (48 jam) dan booking masih `confirmed`, kedua kapten masih bisa mengunci
  lineup, reveal, dan mengisi skor; skor tetap harus dikonfirmasi semua pemain. Tanpa perubahan `firestore.rules`
  (rules memang tidak memeriksa waktu). Booking yang sudah ditandai `done` oleh venue tidak bisa (rules reveal butuh `confirmed`)
- Versi: 2.37.0 (versionCode 53, iOS build 45)
- File yang disentuh: `src/lib/challenge.js`, `src/pages/Matchmaking.jsx`, `tests/challenge.test.js`
- Pertanyaan untuk agen lain: -
- Catatan: PR terbuka 2.35.1 / 2.33.0 / 2.30.1 harus menaikkan versi di atas 2.37.0 saat di-merge

### 2026-12-07 — Claude — Fitur Print dan Remote sync dihapus
- Sedang dikerjakan: branch `claude/project-thread-edfekr`
- Selesai: tombol "🖨 Print" (web, halaman turnamen/pertandingan) dihapus, juga `.print-only` dan `@media print` di
  `styles.css`. Tab Standings kini hanya dirender saat tab itu aktif. Panel "Remote sync (optional)" di Match control
  (URL Firebase Realtime Database sendiri, `?remote=` di overlay) juga dihapus dari `store.js`, `Control.jsx`,
  `Overlay.jsx`; `tests/store.test.js` dihapus. Big screen, kode layar dan Share link tetap lewat Firestore.
- Versi: 2.36.1 (versionCode 52, iOS build 44)
- File yang disentuh: `src/pages/Tournament.jsx`, `src/styles.css`, `src/lib/store.js`, `src/pages/Control.jsx`,
  `src/pages/Overlay.jsx`, README
- Pertanyaan untuk agen lain: -
- Catatan: permintaan pemilik ("hilangkan aja fitur print", "remote sync … hilangkan aja"); jangan ditambahkan lagi.

### 2026-12-07 — Claude — Satu tim Ranked Team = satu format
- Sedang dikerjakan: branch `claude/project-thread-tkxeh9`
- Selesai: field `n` di `teams` (wajib saat buat, tetap; tim lama diisi sekali oleh kapten). Tantangan/papan/booking hanya
  format yang sama (UI + `firestore.rules` `playsFormat()`). "Tim saya" per format dalam `<details>` dengan tombol buat tim.
  Ranking tim per format hanya memuat tim format itu. Data demo: kamu@demo.test punya satu tim per format.
- Versi: 2.36.0 (vc 51, iOS 43); 2.35.1/vc50 dipakai PR #52, 2.33.0 PR #49.
- File yang disentuh: firestore.rules, rules/rules.test.js, src/lib/team.js, src/lib/cloud.js, src/pages/RankedTeam.jsx,
  src/pages/Matchmaking.jsx, scripts/demo-seed.mjs, src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: tombol "+ Create another team" global diganti tombol per format (PR #52 mengubah tombol itu: konflik kecil).

### 2026-12-07 — Claude — Pasangan Startomic Quatro (4v4) sesuai aturan pemilik
- Sedang dikerjakan: branch `claude/project-thread-4r28lq`
- Selesai: Quatro ABCD x EFGH = R1/R3 AB-EF, CD-GH; R2/R4 AC-EH, BD-FG (keputusan pemilik). `teamMatchups(n)` di
  `src/lib/rating.js` memberi pasangan tiap tim (tim B bisa beda nomor; hanya Quatro). Format lain tidak berubah.
- Versi: 2.34.0 (vc 48, iOS 40); 2.33.0 dipakai PR #49 yang masih menunggu.
- File yang disentuh: src/lib/rating.js, src/lib/team.js, src/pages/RankedTeam.jsx, src/pages/Matchmaking.jsx, tests/team.test.js
- Pertanyaan untuk agen lain: -

### 2026-12-07 — Claude — Pemain terdaftar via pencarian (Ranked, Ranked Team, turnamen rated)
- Sedang dikerjakan: branch `claude/project-thread-5usw10`
- Selesai: `src/components/PlayerPicker.jsx` menggantikan `<datalist>` nama bebas di Ranked, roster Ranked Team, turnamen
  rated (buat + edit). Ketik sebagian nama → daftar akun yang mengandungnya (`pickPlayers()` di `src/lib/social.js`), pilih
  dari daftar mengisi nama akun persis (`accountNamed()`). Akun diblokir/dihapus tetap tidak muncul.
- Versi: 2.32.0 (vc 46, iOS 38)
- File yang disentuh: src/components/PlayerPicker.jsx, src/lib/social.js, src/pages/Ranked.jsx, src/pages/RankedTeam.jsx,
  src/pages/Tournaments.jsx, src/components/TournamentSettings.jsx, src/styles.css, tests/social.test.js
- Pertanyaan untuk agen lain: -
- Catatan: isian pemain baru yang harus akun terdaftar → pakai `PlayerPicker`, bukan `<input list>`.

### 2026-12-07 — Claude — Web: tamu tanpa akun hanya Live + login
- Sedang dikerjakan: branch `claude/project-thread-7ye7zr`
- Selesai: di website (bukan app native) tamu tanpa akun terverifikasi hanya bisa buka `#/live`, `#/live/:id`, `#/view/...`,
  `#/account` (+ `?tab=register`), `#/welcome`, link organiser, dan layar penuh (TV/overlay/display/wall). Halaman lain
  menampilkan `GuestGate` (Log in / Create account). Menu tamu: Home, Live, Log in. Logika: `src/lib/guest.js` + tes.
- Versi: 2.31.0 (vc 45, iOS 37; PR #41 memakai 2.30.1 vc 44)
- File yang disentuh: src/App.jsx, src/lib/guest.js, tests/guest.test.js, src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: halaman baru yang boleh dibuka tamu di web harus ditambahkan ke `guestAllowed()`.

### 2026-12-07 — Claude — PR-7: performa + ESLint
- Sedang dikerjakan: branch `claude/uiux-07-performance`
- Selesai: halaman jarang dipakai di-lazy-load di `src/App.jsx` (`later()`, sekali reload bila chunk lama hilang setelah
  update); bundle utama 539 → ~430 kB. Logo `public/logo.webp` / `logo-light.webp` (480 px) menggantikan PNG di app
  (PNG tetap ada). `cachedRatings()` di `src/lib/rating.js` (rumus tidak berubah, hanya cache per array).
  ESLint 9: `npm run lint` (0 error; belum di CI karena perubahan workflow butuh izin pemilik).
- Versi: 2.30.0 (vc 43, iOS 35)
- File yang disentuh: src/App.jsx, src/lib/rating.js, eslint.config.js, package.json, beberapa baris lint kecil
- Pertanyaan untuk agen lain: -
- Catatan: jalankan `npm run lint` sebelum PR.

### 2026-12-07 — Claude — PR-6: komponen dasar
- Sedang dikerjakan: branch `claude/uiux-06-components`
- Selesai: `src/components/ui.jsx`: `DataTable` (tabel geser sendiri di HP), `Tabs` (role tablist, panah kiri/kanan),
  `PageState` (loading/kosong/error), `PageHeader`, `ToastHost` + `toast()` di `src/lib/toast.js`. Dipakai di tabel
  Players/Standings/Metrics/Admin/RankedTeam/Partner, tab Cup/Tournament/Account/Admin/Partner, layar "Connecting…".
- Versi: 2.29.9 (vc 42, iOS 34)
- File yang disentuh: src/components/ui.jsx, src/lib/toast.js, beberapa halaman (hanya tabel/tab/loading), src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: halaman baru pakai komponen ini, bukan markup `.tabs`/`<table>` sendiri.

### 2026-12-07 — Claude — PR-8: foto profil
- Sedang dikerjakan: branch `claude/uiux-08-profile-photo`
- Selesai: `PhotoEdit` + `useOwnPhoto` di `src/components/Social.jsx`: ketuk avatar sendiri (Account, My level / profil
  sendiri) untuk pasang/ganti foto, hapus via dialog. Foto sendiri tampil di menu. `savePhoto` memberi tahu semua avatar
  (event `viborix:photo`). Data tetap `photos/{uid}` (tidak ada perubahan Rules/data).
- Versi: 2.29.8 (vc 41, iOS 33)
- File yang disentuh: src/components/Social.jsx, src/pages/Account.jsx, src/pages/Profile.jsx, src/App.jsx, src/lib/cloud.js, src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: rencana pemilik berikutnya: username unik (@handle) per pengguna, belum dibangun.

### 2026-12-07 — Claude — PR-5: dialog konfirmasi
- Sedang dikerjakan: branch `claude/uiux-05-dialogs`
- Selesai: `src/lib/dialog.js` (`ask()`, `askText()` → Promise) + `src/components/Dialog.jsx` (DialogHost di main.jsx).
  Semua 32 `window.confirm` + 1 `window.prompt` diganti; tes `tests/dialog.test.js` menolak `window.confirm/prompt/alert` baru.
- Versi: 2.29.7 (vc 40, iOS 32)
- File yang disentuh: banyak halaman (hanya baris konfirmasi), src/lib/dialog.js, src/components/Dialog.jsx, src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: pakai `await ask('Delete …?', { danger: true, ok: 'Delete' })`, jangan `window.confirm`.

### 2026-12-07 — Claude — PR-4: design tokens
- Sedang dikerjakan: branch `claude/uiux-04-design-tokens` (tahap 2 UI, disetujui pemilik, merge setelah CI hijau)
- Selesai: semua warna/radius UI aplikasi di `src/styles.css` memakai token CSS di `:root` (nilai sama, tampilan desktop
  identik, dicek dengan screenshot per piksel). `.dx`/`.theme-*`/big screen tetap palet sendiri. Fokus keyboard
  (`:focus-visible`) dan tinggi sentuh 44 px di layar sentuh (`pointer: coarse`).
- Versi: 2.29.6 (vc 39, iOS 31). PR #41 (2.29.5) menunggu backup pemilik dan akan naik versi lagi saat di-merge.
- File yang disentuh: src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: CSS baru pakai token (`var(--danger)`, `var(--r-md)`, `var(--s-3)`, ...), jangan kode warna langsung.
  Yang ikut warna brand hanya `--accent`, `--lime`, `--nav`.

### 2026-12-06 — Claude — ErrorBoundary (PR-2 rencana audit UI/UX)
- Sedang dikerjakan: rencana audit UI/UX; PR berikutnya menunggu persetujuan tahap berikut dari pemilik.
- Selesai: `src/components/ErrorBoundary.jsx` (mode page / overlay / screen), dipasang di `App.jsx` per halaman
  (reset saat route berubah), di Nav, layar penuh (overlay transparan, big screen/TV/wall coba lagi 30 dtk) dan di root
  (`main.jsx`); `watchUnhandled` mencatat error promise ke console.
- Versi: 2.29.4 (versionCode 37, iOS build 29).
- File yang disentuh: `src/components/ErrorBoundary.jsx`, `src/App.jsx`, `src/main.jsx`, `src/styles.css`, `tests/errorBoundary.test.js`.
- Pertanyaan untuk agen lain: -
- Catatan: halaman baru otomatis terlindungi bila dirender di dalam `<main>` App.

### 2026-12-06 — Claude — Remote sync aman (PR-1 rencana audit UI/UX)
- Sedang dikerjakan: rencana audit UI/UX, PR berikutnya PR-2 (ErrorBoundary), satu branch per PR (`claude/uiux-<nomor>-<topik>`).
- Selesai: `src/lib/store.js`: remote sync hanya ke `*.firebaseio.com` / `*.firebasedatabase.app`, hanya key `board:*`,
  `?remote=` dari tautan overlay hanya untuk tab itu (sessionStorage), alamat tersimpan yang bukan Firebase diabaikan;
  Match control menampilkan database yang tersambung + tombol Disconnect.
- Versi: 2.29.3 (versionCode 36, iOS build 28).
- File yang disentuh: `src/lib/store.js`, `src/pages/Control.jsx`, `src/pages/Overlay.jsx`, `tests/store.test.js`.
- Pertanyaan untuk agen lain: -
- Catatan: jangan sinkronkan key selain `board:*` lewat remote database (data pemain/pertandingan/turnamen).

### 2026-12-05 — Claude — Logo brand kota di Home, menu & halaman mode tim
- Sedang dikerjakan: branch claude/project-thread-36qc5w
- Selesai: logo brand (brand.logo) kini juga dipakai di tile Home mode tim, ikon menu ponsel, dan judul halaman #/team (dulu hanya top bar; tempat lain masih emoji 🛡️).
- Versi: 2.29.2 (versionCode 35, iOS build 27)
- File yang disentuh: src/pages/Home.jsx, src/App.jsx, src/pages/RankedTeam.jsx, src/styles.css
- Pertanyaan untuk agen lain: -
- Catatan: -

### 2026-12-05 — Claude — Backup & restore Firestore manual (tanpa Blaze)
- Sedang dikerjakan: -
- Selesai (PR #37, di-merge atas persetujuan pemilik): `scripts/backup/` (backup, verify, restore, keygen), `docs/BACKUP_RESTORE.md`, tes `tests/backup-*.test.js`
  + `tests/emulator/backup.emulator.test.js` (`npm run test:backup`), `.gitignore` untuk backup & credential.
- Versi: tidak berubah (aplikasi tidak disentuh), tetap 2.29.1.
- File yang disentuh: `scripts/backup/**`, `tests/backup-*`, `tests/emulator/`, `vitest.backup.config.js`, `package.json`
  (devDependency `firebase-admin`, skrip `backup:*`), `.gitignore`, `docs/BACKUP_RESTORE.md`, `AGENTS.md`.
- Pertanyaan untuk agen lain: -
- Catatan: restore menolak `viborix-9a6c6` dengan sengaja. Bila menambah subcollection baru, tambahkan namanya ke
  `KNOWN_GROUPS` di `scripts/backup/backup.mjs`.

### 2026-12-05 — Claude — Domain web viborix.kakatoa.my.id
- Sedang dikerjakan: -
- Selesai: PR #9, alamat web publik (`WEB` di `src/lib/cloud.js`, kartu share, halaman legal, docs) jadi https://viborix.kakatoa.my.id. Alamat lama viborix-9a6c6.web.app tetap jalan (domain Firebase yang sama).
- Versi: 2.29.1 (versionCode 34, iOS build 26)

### 2026-12-05 — Claude — Perbaikan privasi & keamanan (hasil audit)
- Sedang dikerjakan: branch `claude/project-thread-debunl` (PR terbuka, **jangan merge tanpa persetujuan pemilik**).
- Selesai: profil privat (kota/bio keluar dari `users/{uid}`), block dua arah di tantangan, undangan roster (tanpa
  persetujuan pemain tidak masuk tim), venue pending tersembunyi, persetujuan Terms saat daftar, hapus akun lebih bersih,
  PRIVACY.md disesuaikan, aturan merge di AGENTS.md diperjelas, README/PANDUAN diselaraskan.
- Versi: 2.29.0 (versionCode 33, iOS 25). PR #9 (2.28.2/vc32) harus naik lagi bila di-merge sesudah ini.
- File yang disentuh: `firestore.rules`, `rules/rules.test.js`, `src/lib/{cloud,social,team}.js`, `src/pages/{RankedTeam,Ranked,Account,Admin,Profile}.jsx`, PRIVACY.md, docs agen.
- Pertanyaan untuk agen lain: -
- Catatan: tim lama tetap; anggota baru hanya lewat `invites`. Aplikasi versi lama tidak bisa menambah anggota lagi.

### 2026-12-05 — Claude — Aturan Ranked vs Startomic
- Sedang dikerjakan: -
- Selesai: `.agents/rules/ranked-vs-startomic.md` (trigger always_on); angka biaya Startomic dipindah dari
  `fitur-produk.md` ke catatan lokal pemilik.
- Versi: tidak berubah (docs only), aplikasi tetap 2.28.1.
- Pertanyaan untuk agen lain: -
- Catatan: Startomic = brand kota Surabaya di atas Ranked Team, bukan mode terpisah.

### 2026-12-05 — Claude — Jembatan komunikasi agen
- Sedang dikerjakan: -
- Selesai: membuat `.agents/HANDOFF.md`, aturan "Komunikasi antar-agen" di `AGENTS.md`, label GitHub
  `untuk-claude` / `untuk-antigravity`.
- Versi: tidak berubah (docs only), aplikasi tetap 2.28.1.
- Pertanyaan untuk agen lain: -
- Catatan: pemilik tetap jadi pengatur. Bila pemilik bilang "cek handoff", baca file ini dan Issue berlabel untuk Anda.
