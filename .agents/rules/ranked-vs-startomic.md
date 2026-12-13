---
trigger: always_on
description: Penjelasan penting Ranked / Ranked Team vs Startomic (brand kota Surabaya). Selalu berlaku.
---

# Ranked Play vs Startomic (per 2026-12-13)

Jangan mengubah aturan di bawah tanpa persetujuan pemilik proyek. Detail lengkap: `fitur-produk.md`.

- **Ranked** (perorangan) dan **Ranked Team** adalah mode kompetitif **umum** Viborix. Rating disimpan **per akun**
  (satu rating untuk setiap akun).
- **Ranked Team** adalah nama default mode tim. Format dipilih lewat dropdown **2vs2 sampai 10vs10** (sejak 2.28.0) dan
  **dikunci per match**. Roster tim fleksibel; satu pemain boleh ikut beberapa tim (tapi hanya satu sisi per match).
  Tidak ada batas waktu per set.
- Matchmaking: tantangan langsung (cari nama tim) + papan "Find opponent". Selisih rating tim > 0,5 hanya
  **peringatan**, tidak diblokir.
- **Startomic** adalah **brand kota khusus Surabaya** untuk Ranked Team, bukan mode terpisah. Dikelola lewat
  **City brands** di Admin panel (`#/admin` → Brands). Di Startomic format diberi nama **Duo/Trio/Quatro/Sextet**
  (2/3/4/6 per sisi), bukan "2vs2" dst.
- Startomic **eksklusif di satu venue mitra di Surabaya**: booking lapangan Startomic hanya bisa di venue mitra itu
  (kota eksklusif: PR #15, booking mitra: PR #12).
- Startomic memakai **biaya per pemain per match (kedua tim dihitung)**, ditagih bulanan ke venue; ada halaman Pilot
  metrics + CSV invoice (PR #18, konstanta `FEE_PER_PLAYER`). Angka biaya dan detail kontrak venue **tidak** ditulis di
  repo publik: lihat `viborix-bisnis.local.md` (catatan lokal pemilik).
- **Sejak 2.43.0 (keputusan pemilik 2026-12-13)** Ranked Team/Startomic hanya tampil bagi pemain yang kota asalnya
  punya venue mitra eksklusif aktif; di kota lain disembunyikan (admin tetap melihat). Satu kota = satu brand.
- **Ranked Team = modul venue eksklusif** (pemilik, 2026-12-13). Sejak 2.43.1 form booking dan daftar lapangan mitra
  di Ranked Team hanya memuat venue eksklusif aktif (`teamVenues()` di `booking.js`), juga untuk admin dan kota
  eksklusif tanpa brand. Aturan server (`cityAllows` di firestore.rules) belum diperketat: di kota tanpa dokumen
  `cities/{kota}` server masih menerima booking di venue mitra biasa.
- Halaman `#/team` = ringkasan; tiap bagian (Tim, Tantangan, Booking, Peringkat, Liga, Pertandingan) layar sendiri
  `#/team/<bagian>`.
- Kota lain **tidak** memakai Startomic. Rencananya: aplikasi nasional terpisah (nama sementara "Arenix",
  "powered by Viborix") dengan database rating yang sama. **Baru desain, belum dibangun** — jangan dibuat tanpa izin.
