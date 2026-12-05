# Website BUM Desa Bahtera Nusantara

Website resmi **Badan Usaha Milik Desa Bahtera Nusantara**, Desa Karang Bahagia, Kabupaten Bekasi. Warga bisa membaca berita, melihat unit usaha dan lokasinya, serta memeriksa legalitas dan laporan BUM Desa. Pengurus mengelola semua isinya sendiri lewat halaman admin, termasuk membuat surat resmi.

**🌐 Live:** [bahteranusantara.web.id](https://bahteranusantara.web.id)

![Beranda website BUM Desa Bahtera Nusantara](docs/img/beranda.jpg)

---

## Ringkasan proyek

| | |
|---|---|
| **Klien** | BUM Desa Bahtera Nusantara (badan usaha milik Desa Karang Bahagia, Kab. Bekasi) |
| **Masalah** | Informasi BUM Desa tersebar di grup WhatsApp dan sulit diperiksa warga. Belum ada tempat resmi untuk berita, data usaha, dan dokumen legalitas. Anggaran untuk server dan pengembang sangat terbatas. |
| **Solusi** | Website statis yang cepat di HP, dengan panel admin agar pengurus non-teknis bisa memperbarui isi tanpa bantuan pengembang. |
| **Biaya operasional** | Rp0 per bulan untuk hosting dan database (paket gratis Cloudflare dan Supabase). Biaya yang ada hanya domain. |
| **Periode** | November–Desember 2026, dikembangkan bertahap dari permintaan pengurus |
| **Peran saya** | Analisis kebutuhan bersama pengurus, desain UI/UX, pengembangan frontend dan database, keamanan akses, deployment, dan pendampingan pengurus sebagai admin |

## Fitur

### Untuk warga (publik)
- **Beranda** dengan profil singkat, angka penting, dan kabar terbaru
- **Berita bergaya portal**: rubrik, tag, teras berita, dateline, penulis/editor, galeri multi-foto dengan penampil layar penuh (bisa diusap di HP), dan tombol bagikan
- **Pratinjau tautan berita**: saat dibagikan ke WhatsApp/Facebook, tautan menampilkan judul, kutipan, dan foto berita itu sendiri (lihat [Keputusan teknis](#keputusan-teknis))
- **Unit usaha**: perikanan, peternakan, pertanian, jasa. Tiap unit punya halaman sendiri berisi lokasi (kolam/kandang/petak), ukuran, metode budidaya, komoditas, estimasi panen (kg dan tanggal), peta Google Maps, dan pengelola
- **Transparansi**: identitas badan usaha (dasar pendirian, AHU, NPWP), dokumen legalitas (AD/ART, SK, NIB) dengan pratinjau halaman depan PDF atau foto, ringkasan keuangan, dan laporan
- **Kontak**: tombol WhatsApp di setiap halaman, formulir yang langsung membuka WhatsApp, dan tautan media sosial

### Untuk pengurus (admin)
- Login aman. Hanya email yang terdaftar sebagai admin yang bisa mengubah data.
- **Kelola akun admin dari panel**: tambah pengurus sebagai admin dengan password sementara (akun langsung aktif), atur ulang password, cabut akses, dan ganti password sendiri. Semuanya lewat fungsi PostgreSQL `security definer` yang memeriksa `is_admin()`.
- Kelola berita, galeri, pengurus, unit usaha, lokasi dan wadah, dokumen, kontak, media sosial, dan profil
- **Unggah foto dari HP**: foto dikecilkan otomatis di browser (maks. 1600 px) sebelum diunggah, sehingga hemat kuota dan penyimpanan
- **Pembuat surat resmi**: undangan, permohonan, pemberitahuan, surat tugas, dan surat keterangan. Isinya:
  - kop surat dengan logo
  - nomor surat otomatis (`001/UND/BUMDES-BN/XII/2026`)
  - pratinjau A4 langsung
  - cetak atau simpan PDF
  - arsip surat keluar yang hanya bisa dilihat admin

| Tampilan HP | Pembuat surat (admin) |
|---|---|
| ![Tampilan website di HP](docs/img/tampilan-hp.jpg) | ![Pembuat surat di halaman admin](docs/img/admin-surat.jpg) |

## Galeri

| Berita | Halaman baca berita |
|---|---|
| ![Halaman berita](docs/img/berita.jpg) | ![Halaman baca berita](docs/img/berita-baca.jpg) |
| **Unit usaha** | **Transparansi** |
| ![Halaman unit usaha](docs/img/unit-usaha.jpg) | ![Halaman transparansi](docs/img/transparansi.jpg) |

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | HTML, CSS, dan JavaScript murni (ES modules), **tanpa framework dan tanpa build step** |
| Hosting | Cloudflare Workers (static assets), deploy otomatis dari GitHub, preview per branch |
| Edge | Cloudflare Worker + `HTMLRewriter` untuk meta Open Graph per berita |
| Database & auth | Supabase (PostgreSQL, Row Level Security, Auth, Storage) |
| Pustaka | `supabase-js`, PDF.js (pratinjau dokumen, dimuat saat terlihat) |
| Pengujian | Playwright (HP 320–390 px dan desktop), PGlite (menguji `schema.sql` di PostgreSQL lokal), `wrangler dev` |

```mermaid
flowchart LR
  W[Warga<br/>HP / desktop] -->|halaman statis| CF[Cloudflare<br/>static assets]
  S[WhatsApp / Facebook<br/>crawler] -->|/berita?id=…| WK[Worker<br/>meta Open Graph]
  WK --> CF
  WK -->|berita terbit| SB[(Supabase<br/>PostgreSQL + Storage)]
  W -->|supabase-js, kunci publik| SB
  A[Pengurus<br/>halaman admin] -->|login + RLS is_admin| SB
```

## Keputusan teknis

- **Tanpa build step.** Pengurus atau pengembang berikutnya cukup mengedit file HTML/CSS/JS lalu push. Cloudflare langsung men-deploy-nya, tanpa Node, bundler, atau dependency yang bisa usang.
- **Keamanan di database, bukan di frontend.** Semua tabel memakai Row Level Security. Pengunjung hanya bisa *membaca* data yang sudah terbit. Menulis data hanya bisa dilakukan oleh email yang ada di tabel `admin` (fungsi `is_admin()`). Arsip surat bahkan tidak bisa dibaca publik. Kunci Supabase di frontend adalah kunci publik.
- **Skema yang aman dijalankan ulang.** `supabase/schema.sql` bersifat idempoten (`if not exists`, `drop policy if exists`), jadi pengurus cukup menjalankan ulang seluruh file setiap ada fitur baru tanpa kehilangan data. Kode frontend juga tetap berjalan sebelum skema baru dijalankan.
- **Pratinjau tautan per berita.** WhatsApp dan Facebook tidak menjalankan JavaScript, sehingga semua tautan berita awalnya tampil sebagai "Berita" dengan gambar umum. Sebuah Worker kecil (`worker/index.js`) hanya berjalan untuk `/berita`. Worker itu mengambil berita dari Supabase lalu menyisipkan judul, kutipan, dan foto ke HTML memakai `HTMLRewriter`. Halaman lain tetap file statis.
- **Ramah HP dan koneksi desa.**
  - Teks isi 17 px dan tombol besar
  - Menu bisa digeser
  - Gambar di-*lazy load* dan PDF.js baru dimuat saat kartu dokumen terlihat
  - Foto dikompres di HP sebelum diunggah, dengan cadangan untuk browser HP yang gagal membaca foto
- **Surat yang bisa langsung dicetak.** Surat dibuat sebagai HTML A4. Logo disematkan sebagai data URL agar pasti ikut tercetak, dan dialog cetak menunggu semua gambar siap. Baris kontak di kop mengecil otomatis supaya tetap satu baris. Tanda tangan sengaja tidak disimpan karena penyimpanan berkas bersifat publik.
- **Aksesibilitas.** Tersedia tautan "langsung ke isi", label ARIA pada tombol ikon, dan navigasi keyboard (panah, Esc) pada penampil foto.

## Struktur

```
├── index.html, profil.html, usaha.html, unit.html, berita.html,
│   kegiatan.html, transparansi.html, kontak.html, 404.html
├── css/style.css          # sistem desain: Source Serif 4 + Inter, warna navy & hijau
├── js/
│   ├── config.js          # alamat & kunci publik Supabase
│   ├── sb.js              # utilitas: escape, tanggal Indonesia, WhatsApp, Maps, media sosial
│   ├── data.js            # render data publik (berita, unit, lokasi, dokumen, galeri)
│   └── main.js            # menu, tombol & formulir WhatsApp
├── admin/                 # panel admin (login, CRUD, unggah foto, pembuat surat)
├── worker/index.js        # meta Open Graph untuk halaman berita
├── supabase/schema.sql    # tabel, RLS, storage bucket (idempoten)
├── wrangler.jsonc         # konfigurasi Cloudflare Workers
└── docs/                  # panduan pengelola & gambar README (tidak ikut dipublikasikan)
```

## Menjalankan secara lokal

Situs ini statis. Jalankan server statis apa saja dari folder repo:

```bash
npx serve .
```

Untuk menjalankan bersama Worker halaman berita, seperti di produksi:

```bash
npx wrangler dev
```

## Panduan pengelola

Langkah menyiapkan Supabase, menambah admin, menjalankan ulang skema, mengatur lupa password, dan memakai tiap fitur admin ada di **[docs/PANDUAN-PENGELOLA.md](docs/PANDUAN-PENGELOLA.md)**.

## Proses kerja

Proyek dikerjakan secara iteratif berdasarkan masukan pengurus BUM Desa. Setiap perubahan dibuat di branch terpisah dan diuji otomatis di browser (HP dan desktop) sebelum di-merge. Cloudflare membuat preview per branch, dan setelah merge, perubahan tayang otomatis. Pengembangan dibantu AI coding assistant (Claude Code) sebagai *pair programmer*.

---

Konten, logo, foto, dan dokumen adalah milik BUM Desa Bahtera Nusantara.
