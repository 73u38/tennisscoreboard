---
trigger: glob
globs: src/pages/**, src/components/**, src/styles.css, src/App.jsx, index.html
description: Panduan UI/UX (UI/UX Pro Max, disesuaikan Viborix) untuk setiap perubahan tampilan.
---

# UI/UX

- Setiap perubahan tampilan (halaman, komponen, warna, tipografi, navigasi, animasi, grafik) mengikuti skill proyek
  **`.claude/skills/ui-ux-pro-max/`** (salinan MIT dari UI/UX Pro Max). Baca dulu
  **`.claude/skills/ui-ux-pro-max/references/viborix.md`**: design system Viborix yang sudah ada menang atas saran umum.
- Skill kedua: **`.claude/skills/anti-ui-slop/`** (UIZZE v1.2.13, salinan utuh dari `github/awesome-copilot`, commit
  `72b50b3`) untuk menilai hierarki dan kesederhanaan layar. Baca `SKILL.md`, lalu **satu** playbook saja: `reference/polish.md`
  (merapikan), `distill.md` (menyederhanakan), `new-work.md` (layar baru), `operate.md` (panel), `audit.md` (audit).
  Urutan bila bertentangan: pemilik > `viborix.md` > anti-ui-slop. UIZZE MCP berbayar **tidak dipakai**.
- Pakai token di `src/styles.css` (bukan kode warna), komponen `src/components/ui.jsx`, dialog `ask()/askText()`
  (`src/lib/dialog.js`), `toast()` (`src/lib/toast.js`). Target sentuh ≥ 44px, kontras ≥ 4.5:1, uji di 375px.
- Cari aturan detail: `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<2-5 kata>" --domain ux`
  atau `--stack react`. Tanpa dependensi, tanpa jaringan.
- Jangan membuat palet/font/design system baru, dark mode, atau mengganti ikon menu tanpa persetujuan pemilik.
- Sebelum PR UI: checklist *Pre-Delivery* di `.claude/skills/ui-ux-pro-max/references/pro-rules.md`.
