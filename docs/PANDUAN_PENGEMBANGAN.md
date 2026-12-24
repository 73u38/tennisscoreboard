# Panduan pengembangan Viborix

Cara melanjutkan proyek ini dari komputer mana pun (kantor, rumah) atau dari HP. Semua yang dibutuhkan ada di GitHub:
kode, tes, dan pembuatan aplikasi Android/iOS (otomatis di GitHub Actions).

- Repo: https://github.com/73u38/tennisscoreboard (branch `main`)
- Web: https://viborix.kakatoa.my.id/ (Firebase Hosting, domain sendiri; alamat lama https://viborix.kakatoa.my.id/ tetap jalan) — setiap push ke `main` langsung online ±2 menit
- Kebijakan privasi: https://viborix.kakatoa.my.id/privacy · Hapus akun: https://viborix.kakatoa.my.id/delete-account (dua URL ini untuk Google Play)
- Firebase: https://console.firebase.google.com/project/viborix-9a6c6 (akun Google pemilik, paket Spark gratis)
- Premium (langganan Google Play, Cloud Functions): lihat `docs/PREMIUM.md`

## 1. Dari HP (tanpa install apa pun)

| Mau apa | Caranya |
|---|---|
| Lihat / ubah satu file kecil | Buka repo di browser HP, buka file, tombol ✏️ (Edit), lalu **Commit changes**. |
| Editor lengkap di browser | Di halaman repo tekan tombol titik `.` (atau ganti `github.com` → `github.dev`). Bisa edit banyak file, belum bisa menjalankan aplikasi. |
| Editor + menjalankan aplikasi | **Codespaces**: tombol hijau **Code → Codespaces → Create codespace on main**. Lingkungan sudah disiapkan (`.devcontainer/`: Node 22, Java 21, `npm ci` otomatis). Di terminal: `npm run dev`, lalu buka port 5173 yang muncul. Kuota gratis GitHub ±60 jam/bulan; **Stop** codespace bila selesai. |
| Ambil APK terbaru | Tab **Actions** → *Build web, Android and iOS* → run teratas yang hijau → bagian *Artifacts* → `viborix-android-debug-apk` (perlu login GitHub, berupa zip berisi APK). |
| Menyuruh Claude | Aplikasi Claude di HP (Claude Code di web, https://claude.ai/code) bisa membuka repo ini dan membuat perubahan + commit. |

Setiap commit ke `main` otomatis: tes dijalankan, web di-deploy, APK Android & aplikasi iOS simulator dibangun.

## 2. Dari PC (Windows / Mac / Linux)

Yang perlu dipasang sekali:
1. **Git** dan **Node.js 22** (https://nodejs.org).
2. Opsional untuk tes aturan keamanan Firestore: **JDK 21** (atau Android Studio, pakai JDK bawaannya).
3. Opsional untuk build Android lokal: Android Studio (SDK 36). iOS hanya bisa di Mac dengan Xcode.

```bash
git clone https://github.com/73u38/tennisscoreboard.git
cd tennisscoreboard
npm ci                 # pasang paket (sesuai package-lock.json)
npm run dev            # http://localhost:5173
npm test               # tes logika (skor, turnamen, klasemen, rating)
npm run test:rules     # tes aturan keamanan Firestore di emulator (perlu JDK 21)
npm run build          # hasil web di dist/
```

Windows (Git Bash) bila `npm run test:rules` tidak menemukan Java:
```bash
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
```

Selesai mengubah: `git add -A && git commit -m "…" && git push`. Sebelum mulai di komputer lain: `git pull`.

### Menguji dengan database tiruan (tanpa menyentuh data online)
```bash
npm run emulators                        # Auth + Firestore lokal (terminal 1)
VITE_FIREBASE_EMULATOR=1 npm run dev     # aplikasi memakai emulator (terminal 2)
```
Dua akun sekaligus di satu PC: buka `http://localhost:5173` dan `http://helper.localhost:5173` (penyimpanannya terpisah).

## 3. Aturan kerja

- **Commit** atas nama `73u38` (`git config user.name 73u38`, `git config user.email 6307962+73u38@users.noreply.github.com`).
- **Versi**: naikkan di `package.json`, `android/app/build.gradle` (`versionName` + `versionCode` +1), `ios/App/App.xcodeproj/project.pbxproj`
  (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`), dan tambahkan entri paling atas di `src/lib/changelog.js` — tes `changelog.test.js` memeriksa semuanya sama.
- **Aturan Firestore** (`firestore.rules`): setelah diubah, jalankan `npm run test:rules` dan tambah tes di `rules/rules.test.js`.
  Rules **dipublish otomatis** oleh workflow `firestore-rules.yml` saat di-merge ke `main` (hanya bila tesnya lulus);
  jangan tempel manual di console. Deploy web TIDAK mengubah aturan maupun data.
- Data online tidak pernah terhapus oleh deploy. Reset data hanya lewat **Admin panel** (`#/admin` → System)
  (admin = dokumen `admins/{uid}` yang dibuat manual di Firestore).
- Logika murni ada di `src/lib/*` (ada tesnya); tampilan di `src/pages` dan `src/components`.

## 4. Peta kode

```
src/lib/scoring.js    mesin skor tenis/padel (deuce, golden point, Star Point FIP, tiebreak, super tiebreak)
src/lib/padel.js      Americano / Mexicano: jadwal, skor, klasemen + kompensasi, edit turnamen, gabung perubahan antar organiser
src/lib/cup.js        Tournament: grup (round robin), bracket gugur, jadwal jam & lapangan, juara
src/lib/motion.js     animasi klasemen (baris bergeser ke posisi baru)
src/lib/rating.js     rating 0,5–7, kalibrasi, konfirmasi skor oleh 4 pemain
src/lib/cloud.js      Firebase: akun, login Google (web + Android/iOS), sinkron, link share, co-organiser
src/lib/card.js       kartu hasil 1080×1350 untuk Instagram dll.
src/lib/native.js     fitur HP (getar, layar tetap menyala, tombol kembali, share)
firestore.rules       siapa boleh membaca/menulis apa (diuji di rules/rules.test.js)
android/, ios/        proyek Capacitor; jangan diedit manual kecuali konfigurasi (jalankan `npx cap sync` setelah npm install)
.github/workflows/    mobile.yml (tes + APK + iOS), pages.yml (deploy web)
```

## 5. Login Google di aplikasi Android / iOS

- Memakai plugin `@capgo/capacitor-social-login` (hanya Google; Facebook/Apple tidak dibundel, lihat `capacitor.config.json`).
  Token Google dipakai untuk masuk ke Firebase (`nativeGoogle` di `src/lib/cloud.js`).
- Client ID (bukan rahasia) ada di `src/lib/cloud.js` (`GOOGLE`). Di Google Cloud: *Web client*, *Android client* (paket
  `com.kakatoanetwork.viborix` + SHA-1) dan *iOS client* (bundle id, URL scheme di `ios/App/App/Info.plist`).
- APK debug ditandatangani kunci bersama `android/app/viborix-debug.keystore` (sandi `android`, bukan rahasia) agar SHA-1 selalu
  `0F:5E:1F:E4:34:E4:76:09:4C:16:3A:A1:DB:47:C9:29:F7:91:04:53` — sudah terdaftar di Firebase.
- **Rilis Play Store**: buat kunci rilis sendiri (simpan baik-baik, jangan di-commit), lalu tambahkan SHA-1 kunci rilis
  **dan** SHA-1 "App signing key" dari Play Console di Firebase → Project settings → Android app → *Add fingerprint*.
  Tanpa itu login Google di versi Play Store gagal.
- **App Store**: Apple mewajibkan "Sign in with Apple" bila ada login Google (perlu akun Apple Developer).

## 6. Fitur turnamen penting

- **Tiga mode** (menu atas): **Ranked** (`#/ranked`) = 1 match 4 pemain terdaftar, aturan FIP tetap (best of 3, tiebreak 6-6,
  Star Point), selalu dihitung rating setelah dikonfirmasi ke-4 pemain — satu-satunya yang mengubah level. **Casual** (`#/padel`)
  = Americano / Mexicano (tidak lagi mengubah rating; turnamen rated lama tetap di riwayat). **Tournament** (`#/cup`) = grup +
  bracket. Semua disimpan sebagai dokumen turnamen yang sama (`t.kind` = `ranked` / `cup`, kosong = casual), jadi online,
  co-organiser, gabung skor dari beberapa HP dan *Finish* berlaku untuk ketiganya.
- **Tournament**: peserta pasangan tetap, atau pemain perorangan yang dipasangkan aplikasi (acak / urutan). Grup diisi
  *snake* (A B C D D C B A) menurut urutan unggulan; juara grup ketemu runner-up grup lain; kalau jumlah lolos bukan 2ⁿ,
  unggulan teratas dapat *bye*. Match gugur menyimpan asalnya (`src`), pasangan diisi otomatis oleh `resolve()` setelah grup
  selesai. Jadwal otomatis (jam mulai, menit per match, jumlah lapangan); jam/lapangan yang diketik manual tidak ditimpa
  kecuali dicentang. Venue + alamat (link Google Maps) + tanggal tampil di halaman, link publik dan big screen.
- **Big screen** (`📺`): Casual = lapangan ronde ini + klasemen bergerak + podium; Tournament = lapangan yang sedang/akan main,
  tabel grup dan bracket bergantian tiap 15 detik, jadwal berikutnya, podium juara.

- **Kompensasi main lebih sedikit**: pemain yang main lebih sedikit (karena giliran istirahat / masuk belakangan) mendapat
  rata-ratanya sendiri per pertandingan yang tidak dimainkan (poin; mode games juga menang & selisih). Bisa dimatikan di
  pengaturan turnamen ("Fewer matches"). Turnamen lama tanpa pengaturan ini tidak berubah. Pemain yang keluar tidak dikompensasi.
- **Co-organiser**: pemilik turnamen online → **👥 Organisers** → *Create invitation link* (berlaku 7 hari, bisa dipakai
  beberapa orang) → kirim lewat WhatsApp. Sejak 2.56.0 link saja tidak memberi akses: penerima login
  (akun dengan e-mail terverifikasi) lalu **Ask for access**, dan pemilik menekan **Approve** / **Decline** di Organisers
  (juga muncul di notifikasi). Setelah disetujui ia bisa mengisi skor, menambah ronde, dan mengubah
  pengaturan. Skor dari beberapa HP digabung per lapangan (yang terbaru menang) dan muncul langsung di HP lain. Pemilik bisa
  mencabut link (*Stop link*) atau mengeluarkan organiser (*Remove*); hanya pemilik yang bisa menghapus turnamen.
  Firestore: `invites/{token}`, `joins/{turnamen}_{uid}` (permintaan) dan `organisers/{turnamen}_{uid}`.
- **Turnamen selesai**: tombol **🏁 Finish tournament** (pemilik atau co-organiser) mengunci skor, ronde, dan pengaturan di semua HP.
  Hanya pemilik yang bisa **Open again**. Dijaga juga oleh aturan Firestore (field `finished` di dokumen turnamen): co-organiser
  tidak bisa menulis turnamen / pertandingan yang sudah selesai. Konfirmasi skor oleh pemain tetap bisa.
- **Rating pemain, kalibrasi otomatis dan cek smurf** (2.44.0, `src/lib/rating.js`): level awal yang dipilih pemain hanya
  tebakan. Setiap pemain punya angka ketidakpastian (`uncertainty`, mulai 1,0) yang mengecil setiap kali hasil sesuai
  levelnya dan membesar lagi bila hasilnya jauh dari perkiraan. Selama status **kalibrasi**, level bergerak lebih cepat
  (K 0,2–0,6, dikali sampai 3 untuk hasil yang mengejutkan), jadi pemain jago yang daftar terlalu rendah sampai ke level
  aslinya dalam 2–3 match. Kalibrasi selesai bila ketidakpastian ≤ 0,4 setelah minimal 3 match (paling lama 10 match);
  sebelum itu levelnya sementara dan di daftar Ratings tampil di bawah, tanpa nomor peringkat. **Cek smurf** hanya untuk
  admin (Admin panel → Players, dan "Needs attention"): akun ditandai bila naik 1 level penuh dalam 5 match atau menang
  telak 3 kali beruntun melawan pasangan yang jauh lebih kuat; tanda bertahan 10 match. Akun kalibrasi atau bertanda tidak
  lolos `levelEligible()` (untuk acara yang dibatasi level). Semua dihitung ulang dari seluruh match, tidak ada data baru di
  Firestore. Simulasi: `node scripts/rating-compare.mjs 40 600 10 drift`.
  **Lama tidak main** (2.84.0): setelah 30 hari tanpa match ketidakpastian naik pelan (maks 0,7); bila di atas 0,4 (kira-kira
  3 bulan) match berikutnya menggerakkan level lebih cepat sampai hasilnya cocok lagi. Level tidak turun karena absen, dan
  angka ini tidak ditampilkan di layar mana pun.
- **Update APK Android**: sejak 2.6.0 semua APK ditandatangani kunci yang sama, jadi APK baru terpasang di atas yang lama
  (dari versi ≤ 2.5.0 harus uninstall sekali). Setiap rilis wajib menaikkan `versionCode`.
