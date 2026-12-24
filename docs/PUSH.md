# Notifikasi HP (push)

Aplikasi Android menerima pesan lewat **Firebase Cloud Messaging** (gratis di paket Spark). Yang mengirim adalah **Cloudflare
Worker** kecil di folder `push/` (paket gratis: 100.000 permintaan per hari), karena Cloud Functions butuh paket Blaze.

## Siapa dapat apa

| Penerima | Kapan |
|---|---|
| Pemain | diundang ke tim, match tim baru / batal, lineup dibuka, ditambahkan ke match atau turnamen, hasil perlu dikonfirmasi |
| Kapten | tantangan masuk / ditolak, pemain menerima undangan, lineup lawan terkunci, booking dikonfirmasi / ditolak / dibatalkan venue |
| Pendaftar turnamen | diajak berpasangan, pasangan setuju / menolak / batal, diterima atau dihapus penyelenggara, naik dari daftar cadangan |
| Admin venue | booking baru, booking dibatalkan kapten, venue disetujui |
| Admin Viborix | booking baru di semua venue, pendaftaran venue, laporan pemain atau tim |

Aturannya di `push/events.js`, teks (Indonesia dan Inggris) di `push/texts.js`.

## Cara kerja

1. Pemain menyalakan notifikasi → token HP disimpan di `devices/{token}` (akun + bahasa).
2. Setelah menulis ke Firestore, aplikasi memanggil `https://push.kakatoa.my.id/notify` dengan `{ col, id }` dan ID token login.
3. Worker memeriksa login, membaca dokumennya sendiri dan membandingkannya dengan `pushes/{col}_{id}` (keadaan saat pesan terakhir).
   Aplikasi tidak bisa mengarang pesan, dan satu perubahan hanya dikabarkan sekali.
4. Pemain yang memblokir pengirim tidak mendapat pesannya. Token HP yang sudah tidak aktif dihapus.

Batasan: pesan dikirim hanya bila perubahan dibuat dari aplikasi/web versi 2.58.0 ke atas. iOS belum (butuh akun Apple Developer).

## Pemasangan (sekali, oleh pemilik)

1. **google-services.json**: [Firebase → Project settings](https://console.firebase.google.com/project/viborix-9a6c6/settings/general)
   → *Your apps* → aplikasi Android `com.kakatoanetwork.viborix` → unduh `google-services.json` → simpan di
   `android/app/google-services.json` dan commit. Isinya pengenal publik, bukan rahasia. Tanpa file ini semua kode notifikasi mati.
2. **Service account** di [Google Cloud → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts?project=viborix-9a6c6):
   buat `push-worker` dengan peran **Cloud Datastore User** dan **Firebase Cloud Messaging API Admin**, lalu buat kunci JSON.
   Kunci ini **rahasia** (bisa membaca dan menulis database): jangan di-commit atau dikirim lewat chat.
3. **Cloudflare**: buat [API token](https://dash.cloudflare.com/profile/api-tokens) dari template **Edit Cloudflare Workers** (akun dan zona
   `kakatoa.my.id`), dan catat **Account ID**.
4. Isi tiga [secret GitHub](https://github.com/73u38/tennisscoreboard/settings/secrets/actions): `PUSH_SERVICE_ACCOUNT` (seluruh isi JSON),
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
5. Merge, atau jalankan workflow **Deploy push notification worker**. Alamat `push.kakatoa.my.id` dibuat otomatis.
6. Play Console → Data safety: tambahkan **Device or other IDs** untuk *App functionality* bila belum ada.

## Tes

`npx vitest run tests/push.test.js` (aturan pesan) dan `npm run test:rules` (worker lengkap dengan emulator Firestore, FCM tiruan).
Log pengiriman: Cloudflare dashboard → Workers → `viborix-push` → Logs.
