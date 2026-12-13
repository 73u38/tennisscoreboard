---
trigger: glob
globs: firestore.rules, rules/**, src/lib/cloud.js
---

# Firestore

- Semua akses data lewat `src/lib/cloud.js`; logika murni tetap di `src/lib/*` lain agar bisa dites tanpa Firebase.
- Setiap perubahan `firestore.rules` wajib disertai tes di `rules/rules.test.js` dan lulus `npm run test:rules`.
- Merge ke `main` mem-publish rules otomatis (`.github/workflows/firestore-rules.yml`); rules yang gagal tes tidak
  dipublish. Jangan publish manual lewat console kecuali pemilik minta.
- `signedIn()` mensyaratkan tidak di-ban (`bans/{uid}`) dan login **Google** atau **e-mail terverifikasi** (sejak 2.43.2
  provider lain, mis. anonim/telepon/Facebook, ditolak; menyalakan Facebook berarti mengubah `signedIn()` juga). Admin = dokumen
  `admins/{uid}` (dibuat manual). Turnamen dengan `finished: true` terkunci untuk co-organiser.
- Deploy web tidak pernah menghapus data. Reset data hanya lewat Admin panel → System.
- Jangan simpan token/rahasia di dokumen yang `read: if signedIn()` atau publik (contoh 2.43.2: token undangan
  pertandingan tim dipindah keluar dari `challenges`). Link dari input pengguna (`venues.maps`) hanya `https://`, di rules
  dan di UI (`safeLink()` di `booking.js`). Biaya brand hanya di `brands/{id}/private/billing`; rules menolaknya di
  dokumen publik.
- Privasi: data yang dijanjikan privat di PRIVACY.md harus dijaga **di rules**, bukan hanya disembunyikan di UI (contoh:
  `users/{uid}/private/profile`). Semua yang `read: if signedIn()` bisa dibaca dan di-*list* siapa pun yang login.
- Untuk mencoba: emulator `demo-viborix` (`npm run demo` atau `npm run emulators`), jangan tulis ke produksi.
