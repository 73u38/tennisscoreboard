# Backup & restore Firestore Viborix (tanpa Blaze)

Backup manual yang dijalankan dari komputer admin, tetap di paket **Spark** (gratis). Tidak ada Cloud Functions,
tidak ada Blaze, tidak ada layanan berbayar: **biaya tambahan Rp0**.

| Perintah | Fungsi |
| --- | --- |
| `npm run backup:keygen` | sekali saja: membuat kunci enkripsi |
| `npm run backup -- --dry-run` | menghitung dokumen dan perkiraan read, tanpa membuat file |
| `npm run backup` | membuat backup terenkripsi Firestore + akun Authentication |
| `npm run backup:verify -- <file.vbk>` | memeriksa backup sampai tuntas (dekripsi + integritas) |
| `npm run backup:restore -- <file.vbk> --target <project-uji>` | memulihkan ke emulator / project uji (tidak pernah ke produksi) |
| `npm run test:backup` | tes lengkap di emulator (butuh JDK 21) |

Kode: `scripts/backup/`. Tes: `tests/backup-*.test.js` (ikut `npm test`) dan `tests/emulator/backup.emulator.test.js`.

## Apa yang dicadangkan

- **Semua dokumen Firestore** di semua collection, termasuk subcollection (`users/{uid}/private`,
  `challenges/{id}/lineups`, `challenges/{id}/picks`) dan subcollection baru yang ditambahkan kelak (dicari otomatis,
  tidak ada daftar collection yang di-hardcode). Tipe khusus (Timestamp, GeoPoint, bytes, reference, NaN) disimpan apa
  adanya, termasuk `updatedAt` dan tanda `deleted`.
- **Akun Firebase Authentication**: uid, e-mail, status verifikasi, provider (Google / e-mail), status nonaktif, dan
  hash sandi. Tanpa ini, data Firestore tidak bisa dipakai lagi oleh pemiliknya.
- **Tidak perlu**: Firebase Storage (tidak dipakai aplikasi; foto profil ada di Firestore `photos`), `firestore.rules`
  dan kode Hosting (sudah di git). **Tidak termasuk**: data lokal di HP pemain yang belum tersinkron.

Rating tidak disimpan sebagai collection: setiap perangkat menghitungnya dari `matches` + level awal di `users` dan
`teams`. Jadi memulihkan `matches`, `users`, dan `teams` = memulihkan rating.

## Cara kerjanya (singkat)

1. Cek awal: credential di luar folder repo, project cocok, kunci publik ada.
2. Hitung dokumen dengan `count()` (murah: 1 read per 1.000 dokumen) dan **berhenti sebelum membaca** bila perkiraan
   read melebihi `--max-reads` (default 15.000).
3. Semua data dibaca pada **satu titik waktu** (`readTime`), jadi booking dan slot, atau tantangan dan lineup-nya,
   selalu cocok satu sama lain walau pemain sedang menulis. Snapshot ini hanya berlaku ±1 jam di Spark; backup yang
   lebih lama dari 55 menit dibatalkan.
4. Dibaca per halaman 300 dokumen, langsung di-gzip dan dienkripsi ke file `.partial` (memori tetap kecil).
5. Baris penutup (footer) berisi jumlah dokumen per collection dan SHA-256. File baru diberi nama akhir `.vbk` setelah
   footer tertulis. Error apa pun = file dihapus, keluar dengan kode ≠ 0, dan tulisan **BACKUP GAGAL**.

Script backup hanya memanggil API baca, dan service account-nya hanya punya role baca, jadi produksi tidak bisa
berubah walau ada bug.

## 1. Persiapan komputer admin (sekali)

Butuh: Windows dengan Node.js 22 dan repo di `C:\tennisscoreboard` (`git pull`, lalu `npm ci`). JDK 21 hanya untuk tes
emulator.

### 1a. Service account baca-saja untuk produksi

1. Buka [Google Cloud Console → IAM & Admin → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts?project=viborix-9a6c6)
   untuk project `viborix-9a6c6`.
2. **Create service account**, nama `backup-reader`. Beri role:
   - **Cloud Datastore Viewer** (`roles/datastore.viewer`): baca Firestore saja.
   - **Firebase Authentication Viewer** (`roles/firebaseauth.viewer`): baca akun saja.
3. Buka service account itu → **Keys → Add key → Create new key → JSON**. Simpan file ke
   `C:\viborix-secret\backup-reader.json`. **Jangan** pakai `play-upload@` atau service account CI.
4. Kunci folder agar hanya akun Windows Anda yang bisa membaca (PowerShell):

   ```powershell
   mkdir C:\viborix-secret
   icacls C:\viborix-secret /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F"
   ```

5. Set variabel lingkungan (permanen untuk akun Anda; buka terminal baru setelahnya):

   ```powershell
   setx GOOGLE_APPLICATION_CREDENTIALS "C:\viborix-secret\backup-reader.json"
   ```

Script menolak berjalan bila file credential berada di dalam folder repo.

### 1b. Kunci enkripsi

```powershell
cd C:\tennisscoreboard
npm run backup:keygen
```

Masukkan passphrase baru (minimal 12 karakter, gunakan kalimat panjang). Hasilnya di
`C:\Users\<Anda>\.viborix-backup\`:

- `backup-public.pem`: dipakai saat membuat backup. Tidak rahasia.
- `backup-private.pem`: dipakai saat verifikasi dan restore. Terkunci dengan passphrase.

**Wajib**: simpan salinan `backup-private.pem` + passphrase di password manager **dan** di flashdisk offline. Kunci
privat atau passphrase hilang = **semua backup tidak bisa dibuka**. Kunci tidak pernah ditimpa oleh `keygen`.

Enkripsi: setiap backup memakai kunci AES-256 acak yang dibungkus dengan kunci publik RSA-4096 (OAEP-SHA256). Data
dienkripsi AES-256-GCM per potongan 1 MiB; potongan yang diubah, tertukar, hilang, atau file yang terpotong selalu
ketahuan. Komputer yang membuat backup tidak perlu passphrase.

### 1c. Project uji untuk restore (gratis)

1. [Firebase Console](https://console.firebase.google.com/) → **Add project** → nama `viborix-restore-test`, tanpa
   Google Analytics. Tetap paket Spark.
2. **Firestore Database → Create database** (mode production, lokasi sama dengan produksi).
3. **Authentication → Get started** (provider tidak perlu diaktifkan untuk impor).
4. Service account untuk project **uji** saja: nama `restore-writer`, role **Cloud Datastore User** dan
   **Firebase Authentication Admin**. Simpan key ke `C:\viborix-secret\restore-writer.json`. Service account ini tidak
   punya akses ke produksi.
5. Agar sandi lama tetap berlaku di project uji, ambil parameter hash sandi **produksi**: Firebase Console
   `viborix-9a6c6` → Authentication → Users → menu ⋮ → **Password hash parameters**. Simpan sebagai
   `C:\viborix-secret\viborix-hash.json` (rahasia, jangan dibagikan):

   ```json
   { "base64_signer_key": "...", "base64_salt_separator": "...", "rounds": 8, "mem_cost": 14 }
   ```

## 2. Membuat backup

```powershell
cd C:\tennisscoreboard
git pull
npm run backup -- --dry-run     # cek jumlah dokumen dan perkiraan read
npm run backup
```

Hasil di `C:\tennisscoreboard\backups\` (sudah di `.gitignore`):

- `viborix-9a6c6_<tanggal>Z.vbk`: backup terenkripsi.
- `viborix-9a6c6_<tanggal>Z.manifest.json`: tanggal, jumlah dokumen per collection, ukuran dan SHA-256 file. Tidak
  berisi data pemain.

Backup hanya berhasil bila tertulis **BACKUP BERHASIL** dan kode keluar 0.

Pilihan:

| Opsi | Arti |
| --- | --- |
| `--max-reads 15000` | batas read; backup berhenti sebelum melewatinya |
| `--deep-scan` | +1 read per dokumen: cari subcollection di bawah dokumen induk yang sudah dihapus dengan nama subcollection yang belum dikenal. Aplikasi saat ini tidak meninggalkan data seperti itu; jalankan sebulan sekali |
| `--no-auth` | tanpa akun Authentication (tidak disarankan) |
| `--out <folder>` | folder lain di luar repo, misalnya disk eksternal |

**Kuota Spark**: 50.000 read per hari dipakai bersama oleh aplikasi dan backup, reset pukul 15.00 WIB. Backup memakai
sekitar 2 read per dokumen (dokumen + cek subcollection). Bila kuota habis, aplikasi gagal membaca data sampai reset,
jadi jalankan backup sesaat setelah reset dan lihat dulu pemakaian di Firebase Console → Firestore → Usage.

## 3. Memverifikasi backup

```powershell
npm run backup:verify -- backups\viborix-9a6c6_20261207-083000Z.vbk
```

Yang diperiksa: SHA-256 file sama dengan manifest, setiap potongan terdekripsi dengan tag GCM yang valid, potongan
terakhir ada, header dan versi format dikenal, jumlah dokumen per collection dan SHA-256 isi sama dengan footer.
Hasil yang benar: **BACKUP VALID**. Selain itu: jangan pakai file tersebut.

## 4. Restore ke project uji

Restore **selalu** memeriksa file dulu, meminta Anda **mengetik ulang ID project tujuan**, dan memakai `create()`:
dokumen atau akun yang sudah ada tidak pernah ditimpa. Project `viborix-9a6c6` selalu ditolak.

### 4a. Ke emulator (latihan bulanan, tanpa kuota)

Terminal 1:

```powershell
npx firebase emulators:start --only firestore,auth --project demo-restore
```

Terminal 2:

```powershell
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8085"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
npm run backup:restore -- backups\<file>.vbk --target demo-restore
```

Hasil yang benar: **RESTORE BERHASIL**, lalu jumlah dokumen di tujuan sama dengan backup.

### 4b. Ke `viborix-restore-test`

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\viborix-secret\restore-writer.json"   # hanya untuk terminal ini
npm run backup:restore -- backups\<file>.vbk --target viborix-restore-test --hash-config C:\viborix-secret\viborix-hash.json
```

- Project uji harus kosong. Untuk mengulang, hapus database di project uji atau buat project uji baru, lalu tambahkan
  ID-nya ke `VIBORIX_RESTORE_ALLOWED` (dipisah koma).
- Spark project uji hanya boleh 20.000 write per hari. Restore berhenti di `--max-writes` (default 18.000); lanjutkan
  esok hari dengan perintah yang sama ditambah `--resume`.
- Tanpa `--hash-config`, akun e-mail tetap dipulihkan tetapi harus reset sandi; akun Google tidak terpengaruh.
- Akun dipulihkan dengan uid yang sama, jadi semua relasi (`users`, `teams.members`, `matches.players`, `bookings.captain`)
  tetap utuh.

### 4c. Restore darurat ke produksi

Script ini **tidak pernah** menulis ke produksi (keputusan pemilik 2026-12-05). Bila produksi rusak:

1. Jangan panik dan jangan menghapus apa pun. Catat kapan kerusakan terjadi.
2. Buat backup baru kondisi sekarang (`npm run backup`), agar kondisi rusak pun bisa dibandingkan.
3. Pulihkan backup terakhir yang sehat ke `viborix-restore-test` (bagian 4b) dan periksa datanya di sana.
4. Putuskan apa yang harus dikembalikan: beberapa dokumen saja (salin manual lewat Firebase Console dari project uji)
   atau banyak data (minta developer menulis script sekali pakai untuk kejadian itu, ditinjau dan dijalankan oleh
   pemilik sendiri dengan service account sementara, mode create-only, lalu key-nya dihapus).
5. Setelah selesai, buat backup baru lagi dan verifikasi.

## 5. Jadwal mingguan

Paket Spark tidak punya backup otomatis, jadi jadwalnya manual:

- **Setiap Senin pukul 15.30 WIB** (sesaat setelah kuota harian reset): `git pull`, `npm run backup`,
  `npm run backup:verify -- <file>`, salin file ke disk eksternal dan Google Drive.
- **Sebulan sekali**: tambah `--deep-scan`, lalu latihan restore ke emulator (bagian 4a).
- **Tiga bulan sekali**: restore ke `viborix-restore-test` dan rotasi key service account.

Pasang pengingat berulang di Google Calendar. Bila ingin otomatis di komputer admin, Windows Task Scheduler bisa
menjalankan backup tanpa passphrase (hanya kunci publik yang dipakai). Buat `C:\viborix-secret\backup-weekly.cmd`:

```bat
@echo off
cd /d C:\tennisscoreboard
call npm run backup >> C:\viborix-secret\backup.log 2>&1
```

lalu Task Scheduler → Create Basic Task → Weekly, Senin 15:30 → Start a program → file `.cmd` tersebut. Verifikasi
tetap manual (butuh passphrase). Periksa `backup.log` setiap minggu: harus ada **BACKUP BERHASIL**.

## 6. Mengelola file backup dan enkripsi

- **Aturan 3-2-1**: 3 salinan (laptop, disk eksternal, Google Drive pribadi), 2 media berbeda, 1 di luar rumah. File
  `.vbk` sudah terenkripsi, jadi aman di Google Drive gratis (15 GB).
- **Simpan**: 4 backup mingguan terakhir + 1 backup per bulan selama 3 bulan. Hapus yang lebih lama.
- **Jangan** kirim file backup lewat WhatsApp / e-mail, dan jangan pernah taruh di repo (repo ini PUBLIK).
- **Kunci privat + passphrase** hanya di password manager dan flashdisk offline, tidak di Google Drive yang sama
  dengan backup.
- **Rotasi key service account** tiap 90 hari: buat key baru, ganti file di `C:\viborix-secret\`, hapus key lama di
  Cloud Console.
- **Laptop hilang / key bocor**: segera hapus key di Cloud Console → Service Accounts → Keys. Karena role-nya baca-saja,
  data tidak bisa diubah, tetapi bisa dibaca: anggap sebagai insiden data pribadi.
- **Ganti kunci enkripsi** (misalnya passphrase bocor): `npm run backup:keygen -- --dir C:\Users\<Anda>\.viborix-backup-2`,
  pakai kunci baru dengan `--key`, dan simpan kunci lama selama backup lama masih disimpan.

## 7. Troubleshooting

| Pesan | Penyebab dan solusi |
| --- | --- |
| `Set GOOGLE_APPLICATION_CREDENTIALS` | variabel belum diset atau terminal lama; jalankan `setx` (1a) dan buka terminal baru |
| `The service account file is inside the repository folder` | pindahkan JSON ke `C:\viborix-secret\` |
| `The service account is for X, not for Y` | key project yang salah; backup pakai `backup-reader`, restore pakai `restore-writer` |
| `PERMISSION_DENIED` | role service account kurang (1a / 1c) atau API Firestore belum aktif di project uji |
| `Stopped before reading: ~N reads is above --max-reads` | data sudah besar; cek pemakaian kuota hari ini, lalu naikkan `--max-reads` dengan hati-hati (maks ±30.000) |
| `RESOURCE_EXHAUSTED` / `Quota exceeded` | kuota harian Spark habis; tunggu reset 15.00 WIB. Backup yang gagal tidak meninggalkan file |
| `took too long for one consistent snapshot` | koneksi lambat; ulangi di jaringan lebih cepat |
| `FAILED_PRECONDITION ... index` pada query collection group | buka link di pesan error untuk membuat index/pengecualian (gratis), lalu ulangi |
| `Cannot open the private key: wrong passphrase` | passphrase salah, atau file kunci bukan kunci backup |
| `This backup was encrypted for another key` | backup dibuat dengan kunci lain; pakai `--key` ke kunci yang benar (lihat `keyId` di manifest) |
| `damaged or was changed` / `cut off` / `integrity check` | file rusak atau tidak lengkap; pakai salinan lain (disk eksternal / Drive) |
| `PERHATIAN: ... TANPA hash sandi` | service account tidak boleh membaca hash sandi. Tambahkan custom role berisi izin `firebaseauth.configs.getHashConfig` dan `firebaseauth.users.get` ke `backup-reader` |
| `Target is not empty` | project uji harus kosong, atau pakai `--resume` untuk melanjutkan restore yang terhenti |
| `Refused: ... PRODUCTION` | memang disengaja; lihat 4c |

## Keterbatasan

- Backup manual: data di antara dua backup (maksimal 7 hari) bisa hilang. PITR dan backup terjadwal butuh Blaze.
- Snapshot konsisten hanya ±1 jam; data yang sangat besar perlu dibahas ulang (sekitar >20.000 dokumen, backup mingguan
  penuh tidak lagi muat nyaman di kuota Spark).
- Restore memakan kuota tulis project uji (20.000/hari); restore besar berlangsung beberapa hari dengan `--resume`.
- Tanpa `--deep-scan`, dokumen di bawah induk yang sudah dihapus **dan** dengan nama subcollection yang belum pernah
  dipakai tidak ikut. Subcollection yang dipakai aplikasi (`private`, `lineups`, `picks`) selalu ikut.
