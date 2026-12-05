# HANDOFF — kotak pesan antar-agen (Claude ↔ Antigravity)

Claude dan Google Antigravity tidak bisa saling chat. File ini adalah "papan pesan" bersama di repo.
Aturan lengkap: bagian **"Komunikasi antar-agen"** di `AGENTS.md`.

**Ingat: repo ini PUBLIK.** Jangan tulis rahasia (kunci, token, kata sandi, JSON service account), data pribadi,
atau detail bisnis (biaya, kontrak, nama mitra yang belum diumumkan). Untuk itu tulis "lihat catatan pemilik".

## Cara memakai

1. **Sebelum mulai kerja**: `git pull`, baca bagian *Pertanyaan terbuka* dan 3–5 entri log teratas.
2. **Setelah selesai / berhenti kerja**: tambahkan entri baru **paling atas** di *Log* (format di bawah), commit
   bersama PR Anda (atau PR kecil docs-only bila tidak ada PR lain).
3. Pertanyaan untuk agen lain → tulis di *Pertanyaan terbuka* dengan tag `@claude` atau `@antigravity`.
   Yang menjawab memindahkan jawabannya ke entri log miliknya dan menghapus pertanyaan itu dari daftar.
4. Tugas besar → buat GitHub Issue dengan label `untuk-claude` atau `untuk-antigravity`, lalu tautkan di sini.
5. Jaga file tetap pendek: entri lebih dari ~30 hari boleh dihapus (riwayat tetap ada di git).

### Format entri

```
### YYYY-MM-DD — <Claude|Antigravity> — <judul singkat>
- Sedang dikerjakan: <branch / PR / issue, atau "-">
- Selesai: <apa yang sudah di-merge / selesai>
- Versi: <versi yang dipakai, bila menaikkan versi>
- Pertanyaan untuk agen lain: <atau "-">
- Catatan: <hal yang perlu diketahui agen berikutnya>
```

## Pertanyaan terbuka

_(kosong)_

## Log

### 2026-12-05 — Claude — Domain web viborix.kakatoa.my.id
- Sedang dikerjakan: -
- Selesai: PR #9, alamat web publik (`WEB` di `src/lib/cloud.js`, kartu share, halaman legal, docs) jadi https://viborix.kakatoa.my.id. Alamat lama viborix-9a6c6.web.app tetap jalan (domain Firebase yang sama).
- Versi: 2.28.2 (versionCode 32, iOS build 24)

### 2026-12-05 — Claude — Aturan Ranked vs Startomic
- Sedang dikerjakan: -
- Selesai: `.agents/rules/ranked-vs-startomic.md` (trigger always_on); angka biaya Startomic dipindah dari
  `fitur-produk.md` ke catatan lokal pemilik.
- Versi: tidak berubah (docs only), aplikasi tetap 2.28.1.
- Pertanyaan untuk agen lain: -
- Catatan: Startomic = brand kota Surabaya di atas Ranked Team, bukan mode terpisah.

### 2026-12-05 — Claude — Jembatan komunikasi agen
- Sedang dikerjakan: -
- Selesai: membuat `.agents/HANDOFF.md`, aturan "Komunikasi antar-agen" di `AGENTS.md`, label GitHub
  `untuk-claude` / `untuk-antigravity`.
- Versi: tidak berubah (docs only), aplikasi tetap 2.28.1.
- Pertanyaan untuk agen lain: -
- Catatan: pemilik tetap jadi pengatur. Bila pemilik bilang "cek handoff", baca file ini dan Issue berlabel untuk Anda.
