---
trigger: model_decision
description: Keputusan produk Viborix — Ranked, Ranked Team 2vs2-10vs10, Startomic, booking lapangan mitra, brand kota, liga, panel Admin/Venue, profil sosial. Baca sebelum mengubah fitur-fitur ini. Ringkasan wajib: ranked-vs-startomic.md.
---

# Fitur & keputusan produk (per 2026-12-05)

## Mode bermain
- **Ranked** (`#/ranked`): 1 match 4 pemain terdaftar, aturan FIP tetap; rating berubah hanya setelah dikonfirmasi
  pemain. Rating **per akun** (satu rating per akun, sejak 2.10.1).
- **Casual** (`#/padel`): Americano/Mexicano, tidak mengubah rating.
  **Tanpa akun** (2.93.0, pemilik 2026-12-27): link undangan pemain (`#/join/<id>`: isi nama, terima) dan link penyelenggara
  (`#/help/<turnamen>/<token>`: ikut mengatur tanpa persetujuan, 7 hari, bisa dihentikan). Hanya casual; ranked, tim dan turnamen
  dengan akun tetap memakai `#/organise` dengan persetujuan. Kedua link tetap jalan di web walau `GUEST_CASUAL` dimatikan.
- **Tournament** (`#/cup`): grup + bracket, jadwal otomatis, big screen.
  **Pendaftaran** (2.91.0, pemilik 2026-12-24): per turnamen, penyelenggara memilih mengetik nama atau membuka pendaftaran
  lewat Viborix (hanya akun, pasangan harus setuju). Saklar "pemain kalibrasi boleh ikut" (awal: ya; nanti pemilik ingin
  level tetap) dan "hasil dihitung ke rating" (dihitung setelah 4 konfirmasi atau 24 jam, `auto` di match).
- Ketiganya disimpan sebagai dokumen `tournaments` (`t.kind`: `ranked` / `cup` / kosong = casual).

## Ranked Team (`#/team`)
- **Hanya di kota eksklusif** (keputusan pemilik 2026-12-13, 2.43.0): Ranked Team/Startomic tampil hanya bila kota asal
  di profil punya venue mitra eksklusif yang aktif (`teamModeOpen()` di `booking.js`, hook `useTeamMode()` di
  `venues.js`). Di kota lain (atau tanpa kota) menu, ubin Beranda, daftar tim di profil dan notifikasi tim
  **disembunyikan**; link langsung `#/team…` menampilkan "belum tersedia di kota kamu". Admin Viborix selalu melihatnya.
- **Booking hanya di venue eksklusif** (pemilik: "ranked team itu module untuk venue exclusive", 2.43.1): form booking
  dan daftar lapangan mitra memakai `teamVenues()` (venue aktif + `exclusive`), lalu `brandVenues()` bila ada brand.
- **Halaman per layar** (permintaan pemilik 2026-12-13, 2.43.0): `#/team` = ringkasan (hero, undangan tim, daftar
  bagian dengan hitungan), tiap bagian layar sendiri: `#/team/teams`, `/challenges`, `/booking`, `/ranking`,
  `/league` (hanya dengan brand), `/matches`. Dari ringkasan = `pushState` (tombol kembali HP kembali ke ringkasan),
  pindah antar bagian lewat baris chip = `replaceState`. Notifikasi tantangan/lineup membuka `#/team/challenges`.
- Tim tetap dengan roster (default maks **10**, `ROSTER_MAX` di `rating.js`; brand bisa membatasi via `rosterMax`,
  Startomic 8). Roster fleksibel: satu pemain boleh di beberapa tim, tapi hanya di satu sisi per match.
- **Tidak ada yang masuk roster tanpa persetujuan** (sejak 2.29.0): kapten hanya mengundang (`teams.invites`), pemain
  bergabung/menolak sendiri ("Team invitations"); rules menolak kapten menambah `members`. `rosterChange()` di `team.js`.
- **Wakil kapten** (sejak 2.78.0, keputusan pemilik): kapten menunjuk satu atau beberapa anggota (`teams.vices`) yang boleh
  menyiapkan match seperti kapten (booking, tantang/terima, lineup, buka lineup, skor). Nama tim, roster dan wakil kapten
  tetap hanya kapten. Pakai `runsTeam()` di `team.js`, `runs()` di rules.
- Tanpa brand: semua ukuran **2vs2 … 10vs10** (dropdown), nama format "2vs2".."10vs10".
- Pola: pasangan siklis A1A2..ANA1 vs pasangan B bernomor sama, 2 ronde; tiap rubber = aturan FIP resmi (1 set ke 6,
  5-5 ke 7, 6-6 tiebreak ke 7, Star Point). Pemenang = total game terbanyak.
- **Rating pemain** (sejak 2.42.0, disetujui pemilik): hybrid Elo + DUPR, `hasil = ½ menang/kalah + ½ porsi game`
  vs `expected = ½ peluang menang + ½ porsi game yang diharapkan`; menang tidak pernah menurunkan rating, kalah tipis
  melawan tim jauh lebih kuat boleh naik sedikit. Anti-macet: K pemain 0,2 setelah kalibrasi, kenaikan ×1,03
  (`WIN_BONUS`, melawan deflasi Elo), setiap menang/kalah bergerak minimal ±0,01. Team rating tetap K 0,15.
  Uji: `node scripts/rating-compare.mjs 40 600 30 drift`.
- **Auto calibration + anti smurf** (sejak 2.44.0, disetujui pemilik 2026-12-14): skala tetap 0,5–7. Level awal pilihan
  pemain = tebakan; tiap pemain punya `uncertainty` (1,0 → min 0,15) yang mengecil ×0,72 bila porsi game sesuai
  perkiraan dan membesar bila jauh (lebih dari 0,15). Selama kalibrasi K = 0,2…0,6 menurut uncertainty × boost hingga 3
  untuk hasil mengejutkan (maks perubahan 1 level per match). Kalibrasi selesai saat uncertainty ≤ 0,4 dan ≥ 3 match,
  atau setelah 10 match; setelah itu K 0,2 seperti sebelumnya. Pemain kalibrasi tampil di daftar Ratings setelah level
  resmi, tanpa peringkat. `flags` (hanya admin): naik atau turun ≥ 1 level dalam 5 match, atau 3 menang telak beruntun (porsi game
  ≥ 60%) melawan pasangan dengan peluang menang ≤ 25%; tanda aktif 10 match (`flagged`). `levelEligible(r)` = tidak
  kalibrasi dan tidak ditandai: pakai ini bila nanti ada turnamen/liga yang dibatasi level (belum ada di aplikasi).
  Level awal akun baru maksimal 3,5 (`START_MAX`, pemilik 2026-12-24); lebih tinggi = `users.startWish`, disetujui admin.
  Tingkatan Rookie sampai World Player (`TIERS`, satu per level utuh; hanya nama dan warna) tampil **hanya** sebagai nama di halaman
  Rating dan sebagai warna label angka di lineup match tim (pemilik 2026-12-24, 2.86.0); jangan ditambah di layar lain tanpa permintaannya.
  Profil privat: orang lain melihat nama dan foto, bukan rating, kota dan bio (`showsRating`); rata-rata tim dengan pemain privat
  tidak ditampilkan (`showsTeamRating`), supaya angkanya tidak bisa dihitung balik.
- **Confidence tersembunyi** (pemilik 2026-12-24, 2.84.0): mulai 30 hari tanpa match yang dihitung `uncertainty` naik lagi (maks
  0,7) dan match berikutnya diberi bobot lebih besar secara bertahap (`comeback`: 30 hari 1/6, 90 hari ½, 180 hari penuh = K
  kalibrasi), hilang dalam 1 sampai 3 hasil wajar. Rating tidak turun karena absen. **Jangan tampilkan** `uncertainty` /
  `comeback` di layar mana pun, termasuk admin.
- **Tim fleksibel** (keputusan pemilik 2026-12-21, 2.47.0; membatalkan "satu tim = satu format" 2.36.0): tim tanpa
  format, anggota tanpa batas (`ROSTER_MAX` 100 sebagai pengaman; `rosterMax` brand tidak dipakai lagi). Format dipilih per booking/pertandingan, kapten memilih N pemain untuk lineup
  (`canPlay(team, n)` = roster cukup). `teams.n` lama diabaikan (rules masih menerimanya untuk aplikasi lama). "Tim saya"
  satu daftar, satu tombol "+ Tim baru".
- **Tidak ada team rating** (keputusan pemilik 2026-12-21): kekuatan tim = rata-rata level pemain (`teamLevel()`:
  roster, atau lineup setelah dibuka). Rating pemain dihitung per set seperti biasa (hanya yang bermain).
  `computeTeamRatings()` hanya dipakai untuk rekor main/menang/kalah (`teamRecord()`). Peringkat tim = rata-rata level.
- **Pertandingan mendatang** (Matches → "Pertandingan mendatang", `upcomingMatches()`/`matchText()`): siapa vs siapa,
  lineup setelah dibuka, tombol "Salin untuk poster". Poster dibuat desainer (outsource), **tidak** otomatis.
- Matchmaking (`challenge.js`): tantang langsung (cari nama tim) + papan "Cari lawan"; selisih rata-rata level pemain > 0,5 hanya
  peringatan. Lineup dipilih tertutup oleh tiap kapten, dibuka setelah keduanya kunci; terikat ke booking yang sudah
  dikonfirmasi venue. Tidak ada batas waktu per set.
- Setelah lineup dibuka, kapten yang membuka menjadi tuan rumah pertandingan tim; **kapten lawan bergabung sebagai
  co-organiser tanpa link undangan** (sejak 2.43.2, token `challenge:<id>` di `organisers`, dicek di rules). Token
  undangan tidak lagi disimpan di `challenges` (dokumen itu terbaca semua pemain); tuan rumah menghapus token lama.
- **Pindah lapangan & nama lapangan** (permintaan pemilik 2026-12-22, 2.67.0): admin venue memindahkan booking ke lapangan
  lain yang kosong (Venue panel → Bookings / Scores), juga saat match berjalan; jam, lineup dan skor tetap. Nama lapangan
  diisi admin venue di Venue panel → Venue dan tampil di booking, halaman skor, TV dan notifikasi.
- **Admin venue mengisi skor** (permintaan pemilik 2026-12-22, 2.51.0): Venue panel → Scores memuat semua pertandingan tim
  di venue itu (`venueMatches()` di `challenge.js`); admin bergabung sebagai co-organiser tanpa link (token `venue:<id>`,
  `viaVenue()` di rules: lineup sudah dibuka + booking dikonfirmasi/selesai di venuenya). Kapten tetap bisa mengisi, dan
  pemain tetap mengonfirmasi setiap skor (admin tidak bisa mengonfirmasi atas nama pemain).

- **Duo = best of 3** (keputusan pemilik 2026-12-22, 2.72.0; dulu 3 set selalu dimainkan, sebelumnya 4): menang 2 set = selesai,
  set 3 hanya saat 1-1 (`teamBestOf()`, disimpan sebagai `team.bestOf`; match lama tanpa `bestOf` tetap memakai aturannya sendiri).
  Set 3 tetap tersimpan di `t.rounds`, tetapi disembunyikan setelah 2-0. Trio/Quatro/Sextet tidak berubah. Papan skor Duo = skor tiap set (`DuoBoard.jsx`). Match Duo lama masih menyimpan set ke-4; `spareRound()` / `matchRounds()` di `team.js` menyembunyikannya
  selama belum dimainkan (data tidak diubah). Jangan menghitung `t.rounds` langsung untuk match tim.

## Startomic, booking & brand kota
- **Startomic** = brand kota **Surabaya** untuk Ranked Team: hanya di venue mitra eksklusif (`venues.exclusive` +
  `cities/surabaya`), format Duo/Trio/Quatro/Sextet (2/3/4/6 per tim). Sidoarjo/Gresik tidak termasuk.
- **Satu kota = satu brand** (keputusan pemilik 2026-12-13: "1 kota 1 exclusive dulu"). Satu kota boleh punya lebih
  dari satu venue eksklusif (semuanya bisa dibooking), tapi dua brand di satu kota belum didukung.
- Booking lapangan (`booking.js`): kapten tim tuan rumah booking di app, **bayar langsung ke admin venue di luar app**
  (WhatsApp), admin venue mengonfirmasi. Koleksi `venues`, `bookings`, `slots` (kunci per lapangan-jam, semua wajib ditulis bersama booking). Venue bisa
  daftar sendiri (`venues.pending`), disetujui di Admin → Venues.
- Biaya ke Viborix: **per pemain per match, kedua tim dihitung**, ditagih ke venue bulanan (`FEE_PER_PLAYER`,
  halaman Pilot metrics `#/metrics` + CSV). Angka & kontrak: `viborix-bisnis.local.md` (lokal, tidak di repo).
- **Brand kota** (`brands/{id}`, Admin → Brands): nama, logo, warna, kota, venue eksklusif, format & aturan sendiri
  (`formatRules`), liga (`league.js`, poin per bulan/kuartal/tahun), `maxVsSameTeam`, status draft/beta/live. Tema brand
  mengikuti kota di profil (tanpa GPS); aturan match mengikuti kota venue.
  Belum dibuat: mode tanpa booking + konfirmasi kapten, batas premium per brand.
- Kota lain (rencana, **belum dibangun**): aplikasi nasional terpisah (nama sementara "Arenix", "powered by Viborix"),
  liga per kota + ranking nasional, database rating yang sama, pendapatan dari premium (bukan biaya venue).

## Panel
- **Admin panel** `#/admin` (dokumen `admins/{uid}`): Overview, Venues, Bookings, Teams, Players (ban/unban), Reports,
  Metrics, Tournaments (batalkan), Brands, System (reset, `config/app.latest` untuk splash update).
- **Venue panel** `#/partner`: hanya venue miliknya — Bookings, Scores, Court hours, Metrics & invoice, Venue.

## Sosial (fase 1, sudah ada)
Profil publik/privat (foto 256px di `photos/{uid}`, kota, bio), tim di profil, Cari pemain, report pemain/tim (admin
melihat di Reports), block (`blocks/{uid}`). Belum: follow, feed. Notifikasi HP: `docs/PUSH.md`.
- **Profil privat** (sejak 2.29.0): kota/bio **tidak** boleh ada di `users/{uid}` (rules menolak); disimpan di
  `users/{uid}/private/profile` (hanya pemilik + admin). `splitProfile()` di `social.js`. Profil lama dipindah saat
  pemilik login, atau lewat Admin → System → "Move private city and bio".
- **Block**: dua arah untuk tantangan (rules `apart()` di `challenges`: kirim tantangan & ambil slot terbuka ditolak bila
  salah satu kapten memblokir yang lain); di klien pemain/tim yang diblokir disaring dari pencarian, rating, roster,
  ranked, Matchmaking dan papan Cari lawan. Daftar block tetap privat.

## Celah keamanan yang diketahui
Tidak ditulis di repo publik. Lihat catatan lokal pemilik (`viborix-bisnis.local.md`).
- **Konfirmasi skor (2.65.0, keputusan pemilik 2026-12-22):** set pertandingan tim dihitung setelah keempat pemain setuju, atau otomatis
  24 jam setelah skor diisi bila tidak ada yang menolak (`autoAt()` di `rating.js`). Ranked 4 pemain tetap butuh keempatnya.
