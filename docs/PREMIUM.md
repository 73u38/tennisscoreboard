# Viborix Premium (Plus & Club)

Langganan lewat **Google Play Billing**. Status langganan dicek di server (Cloud Functions, folder `functions/`) lalu disimpan
per akun di Firestore (`entitlements/{uid}`), jadi ikut ke semua perangkat dan web. Aplikasi hanya membaca hasilnya;
tidak ada klien yang bisa menulis plan sendiri (lihat `firestore.rules`).

**Status: tersembunyi sampai peluncuran (target Maret 2027).** Selama `VITE_PREMIUM` belum `1`, halaman Premium, badge, dan
teaser hanya terlihat oleh admin Viborix (koleksi `admins`). Rilis publik akhir Januari tidak berubah apa pun.
Prinsip: **yang gratis sekarang tetap gratis**; hanya fitur baru yang masuk plan.

| Plan | Untuk | Isi |
|---|---|---|
| Viborix Plus | pemain | tanpa iklan, statistik lanjutan di My level, badge Plus |
| Viborix Club | venue / organiser | semua isi Plus + logo sponsor di layar besar, Score wall (≤6 lapangan di satu TV), Pro tournament tools (menyusul) |

ID produk ada di satu tempat: `functions/plans.js` (dipakai server dan aplikasi). Ubah di sana bila ID di Play Console berbeda.

## Yang perlu dibuat di Play Console

1. **Upload build dengan Billing dulu.** Play Console baru mengizinkan membuat langganan setelah ada build yang memuat
   library Billing. Versi 2.15.0 sudah memuatnya dan otomatis masuk Internal testing setelah di-merge.
2. **Payments profile** (Settings → Payments profile / Monetization setup): wajib untuk menjual. Isi rekening bank Indonesia.
3. **Monetize → Products → Subscriptions → Create subscription**:

   | Product ID | Nama | Base plan ID | Periode | Harga (usulan, ganti sesuai keputusan) |
   |---|---|---|---|---|
   | `viborix_plus` | Viborix Plus | `plus-monthly` | 1 bulan, auto-renew | Rp 25.000 |
   | | | `plus-yearly` | 1 tahun, auto-renew | Rp 199.000 |
   | `viborix_club` | Viborix Club | `club-monthly` | 1 bulan, auto-renew | Rp 149.000 |
   | | | `club-yearly` | 1 tahun, auto-renew | Rp 1.490.000 |

   Aktifkan (Activate) tiap base plan. Disarankan: grace period 7 hari + account hold 30 hari. Free trial = *offer* opsional.
4. **License testing** (Settings → License testing): tambahkan Gmail penguji, supaya bisa membeli tanpa ditagih.
5. **Real-time developer notifications** (Monetization setup): topic `projects/viborix-9a6c6/topics/play-billing`.
   Di Google Cloud Pub/Sub buat topic itu dan beri `google-play-developer-notifications@system.gserviceaccount.com`
   peran *Pub/Sub Publisher*. Tekan **Send test notification**.
6. **Users and permissions**: undang service account Cloud Functions (`417903230923-compute@developer.gserviceaccount.com`)
   dengan izin *View financial data, orders, and cancellation survey responses* dan *Manage orders and subscriptions*.
   (Service account `play-upload@` untuk CI tetap tanpa izin ini.)

## Firebase / Google Cloud

1. Project `viborix-9a6c6` pindah ke paket **Blaze** (Cloud Functions mewajibkannya). Pasang *budget alert*, mis. Rp 50.000;
   pemakaian normal ada di kuota gratis.
2. Google Cloud console → APIs → aktifkan **Google Play Android Developer API**.
3. Deploy server: `cd functions && npm ci && npx firebase deploy --only functions` (region `asia-southeast2` Jakarta).
4. Publikasikan `firestore.rules` terbaru di Firebase console → Firestore → Rules (seperti biasa).

## Menguji sebelum peluncuran

Login dengan akun admin di build Internal testing → menu 💎 Premium → Subscribe (akun Play harus license tester) →
plan aktif dalam beberapa detik. "Restore purchases" mengirim ulang pembelian bila pengecekan server gagal; pembelian yang
tidak dikonfirmasi server dalam 3 hari otomatis di-refund Google.

## Peluncuran (± Maret 2027)

1. Set `VITE_PREMIUM=1` pada langkah build di `.github/workflows/mobile.yml` dan `firebase-hosting.yml`, naikkan versi.
2. Perbarui Data safety (Purchase history), kebijakan privasi dan Terms (bagian langganan), deskripsi Play Store.
3. Iklan: kode AdMob memanggil `adsAllowed()` / `onAdsAllowedChange()` dari `src/lib/premium.js`; Plus dan Club tanpa iklan.

## Cara kerja singkat

`buy()` membuka lembar pembayaran Play dengan `obfuscatedAccountId` = SHA-256 dari user id → aplikasi mengirim purchase token
ke fungsi `verifyPurchase` → server membaca `purchases.subscriptionsv2` dari Google, memastikan token milik akun itu, menulis
`entitlements/{uid}` + `plan`/`planUntil` publik di `users/{uid}` (untuk badge), lalu meng-*acknowledge* pembelian.
Perpanjangan, pembatalan, refund datang lewat Pub/Sub ke `playNotifications`. Masa berlaku dicek juga di aplikasi, jadi plan
yang habis langsung dianggap gratis walau notifikasi terlambat.
