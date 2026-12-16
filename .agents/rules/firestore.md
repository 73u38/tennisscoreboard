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
- Jangan pernah menyusun pola `matches()` dari data penulis (field atau ID dokumen lain): nilai seperti `.*` ikut dibaca
  sebagai regex. Bandingkan sebagai teks (`id[0:n] == x + '_'`) dan pakai `matches()` hanya dengan pola tetap. Contoh:
  ID `matches/{turnamen_babak_lapangan}` sejak 2026-12-16 dicek dengan `matchId()` (temuan audit S-8).
- Booking lapangan: setiap lapangan dan setiap jam booking wajib punya kunci `slots/{venue_tanggal_jam_lapangan}` dalam
  satu batch. Rules memeriksanya berantai (sejak 2026-12-13): booking butuh kunci pertama, tiap kunci butuh kunci berikutnya
  (urutan `courts`, lalu jam), jadi tidak ada kunci yang bisa dilewati. `getAfter` ke dokumen dalam batch yang sama tidak
  memakai jatah 10 panggilan, tetapi satu evaluasi rules dibatasi 1000 ekspresi: jangan taruh semua cek kunci di aturan
  `bookings` (format terbesar, 4 lapangan x 3 jam, melewati batas itu).
- Privasi: data yang dijanjikan privat di PRIVACY.md harus dijaga **di rules**, bukan hanya disembunyikan di UI (contoh:
  `users/{uid}/private/profile`). Semua yang `read: if signedIn()` bisa dibaca dan di-*list* siapa pun yang login.
- Untuk mencoba: emulator `demo-viborix` (`npm run demo` atau `npm run emulators`), jangan tulis ke produksi.
