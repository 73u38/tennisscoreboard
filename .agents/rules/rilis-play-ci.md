---
trigger: model_decision
description: Rilis Android/iOS Viborix — Google Play Console, signing, workflow CI (mobile.yml, hosting, rules), iklan AdMob + Advertising ID, Premium Play Billing. Baca sebelum menyentuh versi, workflow, build Android/iOS, iklan, atau premium.
---

# Rilis, CI, iklan, premium (per 2026-12-05)

## Google Play
- Paket `com.kakatoanetwork.viborix`, akun developer **Personal**, status Trader (ada iklan + premium).
- Closed test sedang berjalan; rilis publik butuh **12+ tester selama 14 hari** lalu "Apply for production".
- **Managed publishing ON**: setelah CI mengunggah, pemilik tetap menekan *Publish* di Play Console.
- CI mengunggah ke Internal testing **dan** Closed testing (`alpha`) lewat service account Play (secret
  `PLAY_SERVICE_ACCOUNT_JSON`) — **tanpa izin produksi** (pilihan pemilik). Kirim ulang ke closed test: jalankan
  `mobile.yml` di `main` dengan input `closed_test` (skrip `.github/play-promote.mjs`).
- Run CI merah bila Play menolak versionCode baru (dulu 2.18–2.28.0 diam-diam ditolak karena deklarasi Advertising ID).
- Aset listing (ikon, feature graphic, screenshot) tidak ada di repo; disimpan pemilik.

## Signing Android
- Build rilis di GitHub Actions dari secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
  `ANDROID_KEY_PASSWORD`; lokal lewat `android/keystore.properties` (tidak di-commit). Keystore hanya dipegang pemilik.
- APK debug pakai `android/app/viborix-debug.keystore` (sandi `android`, sengaja di repo).
- **Login Google** di build Play butuh SHA-1 *semua* kunci Play (upload, app signing, dan "previous app signing key"
  yang benar-benar dipakai APK dari bundle explorer) terdaftar di Firebase. Bila login Google gagal dengan kode [16],
  cek ini dulu.

## iOS
Belum dirilis: perlu akun Apple Developer, `DEVELOPMENT_TEAM`, dan **Sign in with Apple** (guideline 4.8). Build iOS di
CI hanya manual (menit macOS mahal).

## Web
Firebase Hosting `viborix.kakatoa.my.id` (alamat lama `viborix-9a6c6.web.app` tetap jalan; deploy otomatis dari `main`). Domain sudah aktif.
E-mail kontak `viborix@kakatoa.my.id`. `TERMS.md` masih ada placeholder alamat usaha.
Halaman legal dibangun dari `PRIVACY.md` / `TERMS.md` (`scripts/legal-pages.js`).

## Iklan (AdMob + UMP)
- `@capacitor-community/admob`, banner native **di atas WebView**: elemen yang menempel di bawah layar wajib menambah
  `var(--ad-h)`. Tidak ada banner di `/control`, `/account`, `/confirm`, `/welcome`, display/TV/overlay.
- ID iklan masih **ID tes Google** sampai pemilik memberi App ID + unit ID asli. Ganti di `src/lib/ads.js` (`AD_UNITS`,
  `TESTING=false`), `android/app/build.gradle` (`admobAppId`), `ios/App/App/Info.plist`. `tests/ads.test.js` gagal bila
  campur ID tes/asli. Play Console: Advertising ID = Yes.

## Premium (belum diluncurkan)
Viborix Plus (pemain) & Viborix Club (venue) via Google Play Billing, disembunyikan di balik `VITE_PREMIUM=1` (target
~Mar 2027; sebelum itu hanya admin yang melihat). Verifikasi server = Cloud Functions di `functions/` (belum di-deploy,
butuh paket Blaze). ID produk placeholder di `functions/plans.js`. Checklist lengkap: `docs/PREMIUM.md`.
`premium.js` → `setAdFree()` di `ads.js`.

## Kuota CI
Repo publik → runner standar gratis. Tetap jangan aktifkan iOS/emulator di setiap push (emulator sering timeout).
