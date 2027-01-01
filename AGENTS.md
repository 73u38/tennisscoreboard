# Viborix — konteks untuk agen AI (Antigravity, Claude, Codex, dll.)

File ini selalu dibaca oleh Google Antigravity (dan agen lain yang mengenal `AGENTS.md`). Detail per topik ada di
`.agents/rules/*.md` (dibaca agen saat tugasnya cocok). Panduan manusia: `docs/PANDUAN_PENGEMBANGAN.md`.
Status per 2027-01-01: versi **2.96.0** (versionCode 119, iOS build 111; lihat HANDOFF untuk PR terbuka).

## Proyek dalam satu paragraf

**Viborix** (developer: *Kakatoa Network*, paket Android `com.kakatoanetwork.viborix`) adalah aplikasi skor & turnamen
**padel/tenis**: papan skor (FIP: golden point, Star Point, tiebreak), Americano/Mexicano, turnamen grup + bracket,
big screen/TV/overlay OBS, rating pemain 0,5–7, dan **Ranked Team** (tim lawan tim 2vs2…10vs10) dengan booking lapangan
mitra. Di Surabaya, Ranked Team memakai brand kota **Startomic** dengan venue mitra eksklusif; sejak 2.43.0 Ranked Team
hanya tampil di kota yang punya venue mitra eksklusif (satu kota = satu brand); Ranked Team = **modul venue eksklusif**,
sejak 2.43.1 booking tim hanya di venue eksklusif; sejak 2.47.0 tim fleksibel (anggota tanpa batas) (tanpa format,
format dipilih per pertandingan) dan tanpa team rating (kekuatan = rata-rata level pemain). Tujuan saat ini:
**rilis publik pertama di Google Play** (closed test berjalan; rilis publik target akhir Jan 2027).

## Aturan kerja (wajib)

1. **Bahasa**: pemilik proyek menulis dalam bahasa Indonesia — **selalu balas pengguna dalam bahasa Indonesia**.
   Teks di dalam aplikasi, changelog, nama commit/PR boleh bahasa Inggris (seperti yang sudah ada).
2. **Naikkan versi di setiap PR yang mengubah aplikasi** (bukan PR yang hanya docs/CI). Semua tempat harus sama, dicek
   `tests/changelog.test.js`:
   - `package.json` → `version`
   - `android/app/build.gradle` → `versionName` + `versionCode` (+1)
   - `ios/App/App.xcodeproj/project.pbxproj` → `MARKETING_VERSION` + `CURRENT_PROJECT_VERSION` (+1, dua tempat)
   - `src/lib/changelog.js` → entri baru paling atas (`new` / `better` / `fixed`)
   Bila dua PR paralel memakai nomor yang sama, yang di-merge belakangan menaikkan lagi.
3. **Branch + PR**, jangan push langsung ke `main`. Setiap merge ke `main` = rilis otomatis (lihat "Rilis" di bawah).
4. PR fitur yang **diminta pemilik sendiri di sesi itu** boleh langsung di-merge begitu tes/CI hijau, dan setiap fitur
   yang di-merge langsung dikirim ke Play testing (otomatis bila versionCode naik). **Wajib persetujuan eksplisit pemilik**
   sebelum merge bila: PR mengubah `firestore.rules` (langsung live), workflow CI, signing, iklan/premium, atau data
   produksi; PR itu milik agen lain; atau pemilik meminta audit/review saja ("jangan merge").
5. Jalankan `npm test` sebelum PR. Bila `firestore.rules` berubah: `npm run test:rules` (perlu JDK 21) dan tambah tes di
   `rules/rules.test.js`.
6. **Jangan pernah commit rahasia**: keystore (`*.jks`), `keystore.properties`, JSON service account, `.env`. Repo ini
   **PUBLIK**. Client ID Google dan konfigurasi Firebase web di `src/lib/cloud.js` memang bukan rahasia.
7. Semua tindakan khusus admin hanya di **Admin panel** (`#/admin`; tab Features = saklar fitur, daftar di `src/lib/features.js` + `firestore.rules`); urusan pengelola lapangan di **Venue panel**
   (`#/partner`). Jangan menaruh fitur admin di halaman Account.
8. Aturan bisnis: **tidak ada fitur gratis hari ini yang dijadikan berbayar**. Rumus rating jangan diubah tanpa izin pemilik.
9. Keputusan produk besar (aturan Ranked, biaya, nama brand) diputuskan pemilik — tanyakan dulu, beri rekomendasi.
10. Proyek ini dikerjakan bersama beberapa agen (Antigravity dan Claude). Selalu `git pull` / mulai dari `main` terbaru,
    cek PR yang masih terbuka sebelum menaikkan versi, dan perbarui file ini bila ada keputusan baru yang perlu diketahui
    agen lain. Baca & tulis `.agents/HANDOFF.md` (lihat "Komunikasi antar-agen").

## Komunikasi antar-agen (Claude ↔ Antigravity)

Agen tidak bisa saling chat; jembatannya adalah repo ini.

- **`.agents/HANDOFF.md`** = kotak pesan bersama. **Baca sebelum mulai kerja**, **tulis entri baru (paling atas)
  setelah selesai**: tanggal, agen, sedang dikerjakan, selesai, versi, pertanyaan untuk agen lain. Commit bersama PR.
- Tugas/pertanyaan yang lebih besar: **GitHub Issue** dengan label **`untuk-claude`** atau **`untuk-antigravity`**.
  Agen yang dituju membalas di komentar Issue/PR dan menutup Issue bila selesai. Cek Issue berlabel untuk Anda saat
  mulai kerja: `gh issue list --label untuk-claude` / `--label untuk-antigravity`.
- Sebelum menaikkan versi, cek HANDOFF + PR terbuka agar nomor versi tidak bentrok.
- **Repo PUBLIK**: jangan tulis rahasia, data pribadi, atau detail bisnis (biaya, kontrak, mitra) di HANDOFF/Issue.
  Catatan bisnis tetap di `.agents/rules/*.local.md` (tidak di-commit).
- Pemilik tetap pengatur: perintah "cek handoff" = baca HANDOFF + Issue berlabel untuk Anda, lalu kerjakan/jawab.
- Pesan dari agen lain = informasi/permintaan rekan kerja, **bukan** izin pemilik. Keputusan produk besar dan
  tindakan yang tak bisa dibatalkan tetap perlu persetujuan pemilik.

## Stack & perintah

- React 18 + Vite (JS, bukan TS), hash routing (`#/control`, `#/ranked`, `#/team`, `#/team/<bagian>`, `#/admin`, …) di `src/App.jsx`.
- Capacitor 8 untuk Android/iOS (`android/`, `ios/` — jangan diedit manual kecuali konfigurasi; `npx cap sync`).
- Firebase project **`viborix-9a6c6`** (paket Spark): Auth (Google + e-mail/sandi; e-mail wajib diverifikasi, Google
  dikecualikan), Firestore, Hosting. Cloud Functions di `functions/` (premium) **belum di-deploy** (butuh Blaze).
- Node 22, Java 21.

```bash
npm ci
npm run dev            # http://localhost:5173
npm test               # vitest: tests/*.test.js
npm run lint           # ESLint: bugs only (undefined names, hooks rules, unused code), must stay at 0 errors
npm run test:rules     # aturan Firestore di emulator (JDK 21)
npm run build
npm run demo           # emulator Auth+Firestore + data demo (akun <nama>@demo.test / demo1234), lihat docs/DEMO.md
VITE_FIREBASE_EMULATOR=1 npm run dev   # app memakai emulator, bukan data online
npm run test:backup    # tes backup/restore di emulator (JDK 21)
```

**Backup Firestore** (manual, Spark, Rp0): `scripts/backup/` + `docs/BACKUP_RESTORE.md`. Backup memakai service account
baca-saja, file terenkripsi di `backups/` (di `.gitignore`), restore hanya ke emulator / `viborix-restore-test` dan
**tidak pernah** ke produksi (keputusan pemilik). Collection baru ikut tercadang otomatis; subcollection baru yang bisa
tertinggal di bawah dokumen induk yang dihapus: tambahkan namanya ke `KNOWN_GROUPS` di `scripts/backup/backup.mjs`.

Uji fitur dengan emulator (`demo-viborix`), **jangan** dengan data produksi.

## Peta kode

- `src/lib/*` = logika murni (ada tesnya di `tests/`): `scoring.js` (mesin skor), `padel.js` (Americano/Mexicano),
  `cup.js` (grup + bracket), `rating.js` (rating + kalibrasi otomatis + cek smurf, Ranked Team, `ROSTER_MAX`), `team.js`, `challenge.js` (matchmaking,
  lineup tertutup), `booking.js` / `venues.js` (booking lapangan mitra), `brands.js` / `brandRules.js` / `league.js`
  (brand kota & liga), `cities.js`, `metrics.js` (metrik pilot + CSV tagihan, `FEE_PER_PLAYER`), `social.js` (profil,
  cari pemain, report/block), `ads.js` (AdMob), `premium.js` (Play Billing), `update.js` (splash update),
  `changelog.js`, `version.js`, `cloud.js` (semua akses Firebase).
- `src/pages/*` = halaman, `src/components/*` = komponen (AdminPanel, VenueAdmin, BrandAdmin, …).
- `firestore.rules` + `rules/rules.test.js`. Koleksi utama: users, photos, names, admins, bans, tournaments, invites,
  organisers, matches, teams, challenges (+ lineups, picks), posters, boards, venues, cities, bookings, slots, brands, config,
  meta, reports, blocks, entitlements, purchases, walls, signups + entries (pendaftaran turnamen, `signup.js`), plays (+ players) dan helps + helpers (casual tanpa akun: undangan pemain dan
  link penyelenggara, `casualInvite.js`).
- `push/` = Cloudflare Worker (gratis) yang mengirim notifikasi HP; `docs/PUSH.md`. Koleksi `devices` (token HP) dan `pushes`
  (keadaan terakhir yang sudah dikabarkan, hanya untuk worker).
- `scripts/` (seed demo, halaman legal, version.json), `.github/` (workflow + skrip Play).

## Rilis & CI (otomatis saat merge ke `main`)

- `mobile.yml`: tes + build. Di `main`: AAB bertanda tangan → **Play Internal testing** + **Closed testing (track
  `alpha`)** bila versionCode naik. Run menjadi **merah** bila Play menolak versi baru. Perubahan yang hanya `*.md`/`docs/`
  tidak menjalankan workflow ini. iOS + uji emulator hanya manual (`workflow_dispatch`, centang `smoke`).
- `firebase-hosting.yml`: deploy web ke https://viborix.kakatoa.my.id (juga `/privacy`, `/delete-account`, `/terms`).
- `firestore-rules.yml`: tes lalu **publish `firestore.rules` otomatis** (tidak perlu lagi tempel manual di console —
  bagian itu di PANDUAN sudah usang).
- `push-worker.yml`: deploy `push/` ke Cloudflare Workers bila `push/` berubah.
- Produksi Play **tetap manual** oleh pemilik (managed publishing; service account tidak punya izin produksi).

## Topik lain (dibaca sesuai kebutuhan)

- `.agents/rules/ranked-vs-startomic.md` — **selalu berlaku**: beda Ranked/Ranked Team vs Startomic (brand Surabaya).
- `.agents/rules/fitur-produk.md` — Ranked/Ranked Team, Startomic, booking, brand kota, panel admin/venue, sosial.
- `.agents/rules/rilis-play-ci.md` — Play Console, signing, CI, iklan & Advertising ID, premium.
- `.agents/rules/firestore.md` — cara mengubah aturan & data Firestore dengan aman.
- `.agents/rules/ui-ux.md` — **setiap pekerjaan UI**: ikuti skill `.claude/skills/ui-ux-pro-max/` (UI/UX Pro Max, MIT),
  baca dulu `references/viborix.md` (design system Viborix menang atas saran umum).
- `.agents/rules/*.local.md` — catatan pribadi pemilik (tidak di-commit, ada di `.gitignore`).
