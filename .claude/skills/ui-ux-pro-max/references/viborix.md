# UI/UX Pro Max untuk Viborix

Panduan umum skill ini (`SKILL.md`, `quick-reference.md`, `pro-rules.md`) berlaku untuk Viborix **setelah** disaring
lewat file ini. Bila bertentangan: keputusan pemilik > `AGENTS.md` / `.agents/rules/*` > file ini > saran umum skill.

## Produk & konteks

- Aplikasi skor & turnamen padel/tenis (papan skor, Americano/Mexicano, turnamen, Ranked/Ranked Team, booking venue).
  Dipakai di **HP di pinggir lapangan** (satu tangan, sinar matahari, sering terburu-buru) + layar besar/TV/OBS.
- Platform: web (Firebase Hosting) + Android/iOS lewat **Capacitor** (WebView). Jadi aturan web + aturan mobile
  (`pro-rules.md`: target sentuh, safe area, umpan balik tekan) **dua-duanya** berlaku.
- Stack: React 18 + Vite, JavaScript, **CSS biasa** (`src/styles.css`), hash routing. Pencarian stack: `--stack react`.
  Abaikan saran khusus Tailwind/shadcn/Next.js/React Native.

## Design system yang sudah ada (pakai, jangan buat ulang)

- **Token** di `:root` `src/styles.css`: warna (`--bg --panel --surface --surface-2 --ink --muted --line --accent
  --lime --navy --danger …`), radius (`--r-*`), spasi (`--s-1`…`--s-6` = 4/8/12/16/24/32), `--focus`, `--touch: 44px`.
  CSS baru **pakai token**, bukan kode warna. Butuh warna baru → tambah token di `:root` dulu.
- **Brand kota** (mis. Startomic) hanya mengganti `--accent`, `--lime`, `--nav` (diset di `App.jsx`). Komponen harus
  tetap terbaca untuk warna brand apa pun: teks di atas `--accent` pakai `--on-accent`, cek kontras 4.5:1.
- Layar besar (`.dx`) dan tema papan skor (`.theme-*`) punya palet sendiri; jangan dipaksa ke token aplikasi.
- **Notifikasi** (2.38.0): `src/lib/notifications.js` + `src/pages/Notifications.jsx` (lonceng di menu, *Needs you* di Home). Hal
  baru yang butuh tindakan pemain tambahkan di `notifications()` (dengan tes), bukan banner sendiri per halaman.
- **Halaman dengan banyak bagian** (2.43.0, Startomic `RankedTeam.jsx`): halaman utama = ringkasan berisi ubin
  (`.rt-menu`: ikon, judul, angka/badge, panah); tiap bagian layar sendiri dengan route `#/<halaman>/<bagian>`, baris
  atas `.rt-bar` (link kembali + chip `.jump-bar a`, yang aktif `.active`). Jangan kembali ke satu halaman panjang
  dengan lompatan scroll.
- **Desain baru** (2.92.0, uji coba): `useNewDesign()` (`src/lib/useFeatures.js`), kelas `.design-new` di `<html>`, saklar di Admin
  panel → Features → Trials (`TRIALS` di `features.js`, `config/features.on`, mati sampai dinyalakan; admin selalu melihatnya).
  Baru Beranda (`HomeNew.jsx`), Kontrol skor (`ScorePad.jsx`) dan menu bawah HP (`TabBar`). Desain lama harus tetap utuh sampai
  pemilik memutuskan menghapusnya. Gaya: daftar bergaris `.rows` (bukan kartu di dalam kartu), satu aksi utama per layar.
- **Komponen** `src/components/ui.jsx`: `PageHeader`, `Tabs`, `DataTable`, `PageState` (loading/kosong/error),
  `ToastHost`. Dialog: `ask()` / `askText()` di `src/lib/dialog.js` (jangan `window.confirm/prompt`).
  Pesan singkat setelah aksi: `toast()` di `src/lib/toast.js`. Tombol: `button.primary`, `.small`, `.link`, `.danger`.
- Fokus keyboard sudah global (`:focus-visible`, outline 3px `--focus`); jangan dihapus. `prefers-reduced-motion`
  sudah dihormati; animasi baru wajib ikut.
- Font: tumpukan sistem (Inter/Segoe UI/system-ui). **Jangan** menambah Google Font baru tanpa izin pemilik
  (ukuran bundle & offline). Dasar 15px; teks isi jangan di bawah 12px.

## Prioritas aturan untuk Viborix

1. **Aksesibilitas & kontras** (4.5:1 teks, 3:1 ikon/batas), label pada tombol ikon, warna bukan satu-satunya tanda
   (mis. menang/kalah, status booking: tambahkan teks/ikon).
2. **Sentuh**: target ≥ `var(--touch)` (44px), jarak ≥ 8px, tombol skor besar; umpan balik tekan; tombol
   nonaktif jelas. Aksi berbahaya (hapus, reset skor, walkover) lewat `ask()`.
3. **Kinerja**: halaman di-lazy-load (sejak 2.30.0); gambar WebP; jangan tambah dependensi besar.
4. **Layout**: mobile-first, uji 360–375px, tanpa scroll horizontal (tabel lebar → `DataTable`), safe area
   (`--sal/--sar`, `env(safe-area-inset-*)`).
5. **Navigasi**: tombol kembali dapat diprediksi (`PageHeader back`), deep link `#/…` harus jalan di perangkat lain;
   menu berbasis peran (pemain, penyelenggara, admin venue, super admin). Fitur admin hanya di `#/admin`, venue di
   `#/partner`.
6. **Form**: label terlihat (bukan placeholder saja), error di dekat field, keadaan loading/kosong/error pakai `PageState`.
7. Grafik: legenda + teks, jangan hanya warna.

## Hal yang sengaja berbeda dari saran umum

- **Ikon**: sejak 2.38.0 menu, Home dan notifikasi memakai ikon SVG garis dari `src/components/Icon.jsx` (satu gaya,
  24 px, stroke 2, `currentColor`; atas permintaan pemilik 2026-12-11). Ikon baru tambahkan ke file itu; jangan memakai
  emoji sebagai ikon struktural. Emoji di teks/halaman lain boleh diganti bertahap.
- **Dark mode** belum ada untuk aplikasi utama (hanya layar besar/papan skor). Jangan menambahkannya diam-diam.
- **Bahasa**: UI dua bahasa (id default, en). Tulis teks baru dalam bahasa Inggris di dalam `_t('...')` dari
  `src/lib/i18n.js` dan tambahkan terjemahannya di `src/lib/i18n/id.js`. Nilai dinamis pakai `{0}`; jangan menyambung
  kalimat dari potongan string. Tanggal/jam pakai `locale()`.
- Jangan menjalankan `--design-system --persist` untuk Viborix (palet/gaya baru). Pakai `--design-system` hanya
  sebagai inspirasi, misalnya untuk materi promo terpisah, dan sebutkan bahwa itu saran.

## Alur singkat untuk tugas UI

1. Baca token & komponen di atas, lalu halaman yang diubah.
2. Cari aturan yang relevan (1 maksud, 2–5 kata), contoh dari root repo:
   - `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "form error inline" --domain ux`
   - `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "rerender memo list" --stack react`
3. Implementasi dengan token/komponen yang ada; versi dinaikkan sesuai `AGENTS.md`.
4. Sebelum PR: checklist `pro-rules.md` bagian *Pre-Delivery* (lewati item dark mode), uji 375px,
   `npm test` + `npm run lint`, dan tangkapan layar bila tampilan berubah.
