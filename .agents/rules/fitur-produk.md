---
trigger: model_decision
description: Keputusan produk Viborix — Ranked, Ranked Team 2vs2-10vs10, Startomic, booking lapangan mitra, brand kota, liga, panel Admin/Venue, profil sosial. Baca sebelum mengubah fitur-fitur ini. Ringkasan wajib: ranked-vs-startomic.md.
---

# Fitur & keputusan produk (per 2026-12-05)

## Mode bermain
- **Ranked** (`#/ranked`): 1 match 4 pemain terdaftar, aturan FIP tetap; rating berubah hanya setelah dikonfirmasi
  pemain. Rating **per akun** (satu rating per akun, sejak 2.10.1).
- **Casual** (`#/padel`): Americano/Mexicano, tidak mengubah rating.
- **Tournament** (`#/cup`): grup + bracket, jadwal otomatis, big screen.
- Ketiganya disimpan sebagai dokumen `tournaments` (`t.kind`: `ranked` / `cup` / kosong = casual).

## Ranked Team (`#/team`)
- Tim tetap dengan roster (default maks **10**, `ROSTER_MAX` di `rating.js`; brand bisa membatasi via `rosterMax`,
  Startomic 8). Roster fleksibel: satu pemain boleh di beberapa tim, tapi hanya di satu sisi per match.
- Tanpa brand: semua ukuran **2vs2 … 10vs10** (dropdown), nama format "2vs2".."10vs10".
- Pola: pasangan siklis A1A2..ANA1 vs pasangan B bernomor sama, 2 ronde; tiap rubber = aturan FIP resmi (1 set ke 6,
  5-5 ke 7, 6-6 tiebreak ke 7, Star Point). Pemenang = total game terbanyak.
- **Team rating** = Elo tim sendiri dari hasil tim (awal = rata-rata level roster), per format. Rating pemain hanya
  berubah untuk yang bermain.
- Matchmaking (`challenge.js`): tantang langsung (cari nama tim) + papan "Cari lawan"; selisih team rating > 0,5 hanya
  peringatan. Lineup dipilih tertutup oleh tiap kapten, dibuka setelah keduanya kunci; terikat ke booking yang sudah
  dikonfirmasi venue. Tidak ada batas waktu per set.

## Startomic, booking & brand kota
- **Startomic** = brand kota **Surabaya** untuk Ranked Team: hanya di venue mitra eksklusif (`venues.exclusive` +
  `cities/surabaya`), format Duo/Trio/Quatro/Sextet (2/3/4/6 per tim). Sidoarjo/Gresik tidak termasuk.
- Booking lapangan (`booking.js`): kapten tim tuan rumah booking di app, **bayar langsung ke admin venue di luar app**
  (WhatsApp), admin venue mengonfirmasi. Koleksi `venues`, `bookings`, `slots` (kunci per lapangan-jam). Venue bisa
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
- **Venue panel** `#/partner`: hanya venue miliknya — Bookings, Court hours, Metrics & invoice, Venue.

## Sosial (fase 1, sudah ada)
Profil publik/privat (foto 256px di `photos/{uid}`, kota, bio), tim di profil, Cari pemain, report pemain/tim (admin
melihat di Reports), block (`blocks/{uid}`). Belum: follow, feed, notifikasi push (butuh Blaze + Functions), block belum
memfilter roster/tantangan.

## Celah yang diketahui (belum diperbaiki)
Kota/bio profil privat masih terbaca lewat API; booking hanya mengunci slot lapangan pertama; spam pendaftaran venue;
App Check belum aktif.
