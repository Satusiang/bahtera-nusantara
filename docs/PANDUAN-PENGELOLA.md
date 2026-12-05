# Panduan pengelola website BUM Desa Bahtera Nusantara

Website resmi BUM Desa Bahtera Nusantara, Desa Karang Bahagia, Kecamatan Karang Bahagia, Kabupaten Bekasi.

## Struktur
| Path | Isi |
|---|---|
| `index.html`, `profil.html`, `usaha.html`, `kegiatan.html`, `transparansi.html`, `kontak.html`, `berita.html` | Halaman publik |
| `berita.html` / `berita.html?id=...` | Daftar berita (terbaru ditampilkan besar, tombol "Muat berita lainnya") dan halaman baca berita (bagikan ke WhatsApp, berita lainnya). Berita diisi di admin, tab Berita |
| `unit.html?u=<nama-unit>` | Halaman detail satu unit usaha (mis. `unit.html?u=perikanan`): deskripsi, rincian, dan lokasi |
| `admin/` | Halaman admin (login pengurus) |
| `css/style.css` | Tampilan semua halaman |
| `js/config.js` | **Alamat & kunci Supabase** |
| `js/main.js` | Menu HP, tombol & form WhatsApp, filter galeri |
| `js/data.js`, `js/sb.js` | Mengambil berita, galeri, pengurus, dokumen, kontak dari Supabase |
| `supabase/schema.sql` | Skema database + aturan akses |
| `assets/` | Logo |

Selama Supabase belum diisi di `js/config.js`, website menampilkan isi bawaan di HTML.

## Mengaktifkan mode admin
1. Buat project di [supabase.com](https://supabase.com) (region Singapore).
2. **SQL Editor → New query**, tempel isi `supabase/schema.sql`, klik **Run**.
3. **Authentication → Users → Add user → Create new user**: email `bahteranusantara9@gmail.com` (atau email admin lain), buat password, centang **Auto Confirm User**.
   Email admin lain ditambahkan di SQL Editor: `insert into admin (email) values ('email@contoh.com');`
4. **Authentication → Sign In / Providers**: matikan **Allow new users to sign up** supaya orang luar tidak bisa daftar.
5. **Project Settings → API**: salin *Project URL* dan *anon / publishable key* ke `js/config.js`.
   Jangan pernah memakai *service_role / secret key* di website.
6. Commit → Cloudflare deploy otomatis. Buka `/admin/` dan login.

### Menambah admin / pengurus lain
Setelah admin pertama bisa login, admin berikutnya ditambahkan langsung dari halaman admin, menu **🔑 Akun Admin**. Tidak perlu membuka Supabase.
1. Isi nama, jabatan (opsional), dan email orang tersebut. Tekan **Buat acak** untuk membuat password sementara.
2. Tekan **Tambahkan admin**. Akun login langsung aktif, tanpa email konfirmasi.
3. Kirim info login yang muncul (tombol **Salin** atau **Kirim lewat WhatsApp**). Minta orang tersebut segera mengganti password di **Ganti password saya**.

Di daftar admin juga tersedia:
- **Atur password**: untuk admin yang lupa password (tanpa email reset).
- **Cabut akses**: menghapus akun login orang itu.

Akun sendiri tidak bisa dicabut, dan harus tersisa minimal satu admin. Fitur ini memakai fungsi `admin_tambah`, `admin_atur_password`, dan `admin_hapus` di `schema.sql`.

**Setiap kali `schema.sql` diperbarui** (misalnya fitur baru), jalankan ulang seluruh isinya di SQL Editor. File ini aman dijalankan berulang dan tidak menghapus data yang sudah ada.

## Pratinjau tautan berita (WhatsApp, Facebook, X, Telegram)
Saat tautan berita (`/berita?id=…`) dibagikan, pratinjaunya menampilkan **judul berita, kutipan, dan foto utama**.
- Diatur oleh Worker kecil di `worker/index.js` (lihat `main` dan `run_worker_first` di `wrangler.jsonc`). Worker hanya berjalan untuk halaman `/berita`; halaman lain tetap file statis.
- Kutipan diambil dari kolom **Ringkasan/teras** berita; bila kosong, dari paragraf pertama isi (dipotong ±200 huruf). Jadi isi ringkasan yang menarik.
- Foto pratinjau = foto utama berita. Tanpa foto, dipakai gambar bawaan situs.
- WhatsApp/Facebook menyimpan pratinjau lama per tautan. Untuk tautan yang sudah pernah dibagikan sebelum fitur ini, perbarui lewat [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) (klik "Scrape Again").

## Surat keluar (admin)
Tab **✉️ Surat** di admin untuk membuat surat resmi BUM Desa: Undangan, Permohonan, Pemberitahuan, Surat Tugas, Surat Keterangan, dan Umum (masing-masing dengan contoh isi).
- Nomor otomatis berurutan per tahun: `urut/kode jenis/kode instansi/bulan romawi/tahun`, mis. `001/UND/BUMDES-BN/XII/2026` (bisa diubah).
- Kop surat (logo, nama, alamat, lalu "WA nomor, email, website" dalam satu baris yang otomatis mengecil bila perlu; website — default `www.bahteranusantara.web.id`, bisa diubah di "Pengaturan nomor, kop & penanda tangan bawaan"), pratinjau A4, tombol **Cetak / Simpan PDF**, kolom "Mengetahui" opsional, tembusan.
- Arsip surat keluar: cari, edit, cetak ulang, duplikat, hapus. Tabel `surat` **hanya bisa dibaca admin** (tidak publik).
- Tanda tangan & stempel dibubuhkan basah setelah dicetak; file tanda tangan sengaja tidak disimpan di website.
- Perlu tabel `surat`: **jalankan ulang `supabase/schema.sql`**. Sebelum itu surat tetap bisa dibuat & dicetak, tetapi belum bisa disimpan ke arsip.

## Media sosial
Akun media sosial tampil di footer semua halaman dan di halaman Kontak (klik langsung membuka akunnya di tab baru).
Diatur di admin, tab **Kontak & Profil** → *Media sosial*: pilih platform (Instagram, Facebook, TikTok, YouTube, X, LinkedIn, Saluran WhatsApp, atau tautan lain), isi link lengkap atau cukup `@namaakun`, urutkan, lalu simpan.
Disimpan di `pengaturan` (kunci `kontak`, isian `sosmed`); tidak perlu mengubah database. Selama belum diatur, website menampilkan Instagram @bahtera.nusantara.

## Berita (format portal)
Daftar berita: tab rubrik, headline (1 utama + 3 samping), daftar Terbaru, filter `?kategori=` dan `?tag=`.
Halaman artikel: rubrik, judul, lead, penulis/editor, hari-tanggal-jam WIB, lama baca, foto dengan keterangan & sumber, dateline (mis. **KARANG BAHAGIA –**), tag, tombol bagikan (WhatsApp, Facebook, X, salin tautan), dan Baca juga.
Satu berita bisa punya banyak foto (maks 20): foto pertama menjadi foto utama, sisanya tampil sebagai galeri yang bisa diperbesar dan digeser.
Diisi di admin, tab **Berita**. Memakai kolom `berita.kategori`, `ringkasan`, `penulis`, `editor`, `lokasi`, `jam`, `foto_keterangan`, `foto_kredit`, `tag`, `foto_lain`: **jalankan ulang `supabase/schema.sql`** sebelum dipakai.

## Transparansi: legalitas & dokumen
Halaman Transparansi berisi tiga bagian: **Legalitas & administrasi** (identitas badan usaha + kartu AD/ART, SK, NPWP, NIB, dll.), **Ringkasan keuangan**, dan **Laporan & dokumen**.
Dokumen diunggah di admin, tab **Transparansi**: pilih *Kelompok* (Legalitas & administrasi / Laporan keuangan / Dokumen lainnya), isi jenis, nomor, dan tanggal terbit. File boleh PDF atau foto/scan (maks 10 MB).
Kolom ini memakai `dokumen.kategori`, `jenis`, `nomor`, `tanggal_terbit`: **jalankan ulang `supabase/schema.sql`** sebelum dipakai.

## Lokasi usaha (kolam, kandang, petak)
Setiap unit usaha bisa punya beberapa **lokasi**, dan setiap lokasi berisi daftar **wadah** (kolam/kandang/petak) dengan jenis, ukuran, metode budidaya, dan komoditas.
Halaman Unit Usaha menampilkan kartu tiap unit; klik kartu untuk membuka halaman unit (`unit.html?u=perikanan`) yang berisi lokasi sebagai kartu yang bisa dibuka. Jumlah kolam dan estimasi panen dihitung otomatis.

- Data diisi di admin, tab **Lokasi**.
- Sebutan per unit diatur di tab **Unit Usaha** (mis. Perikanan: *Kolam* / *Jenis ikan*; Peternakan: *Kandang* / *Jenis ternak*).
- Fitur ini memakai tabel `lokasi` dan `wadah`: **jalankan ulang seluruh isi `supabase/schema.sql`** di SQL Editor sebelum dipakai.
- Tiap kartu lokasi punya alamat sendiri, mis. `/unit?u=perikanan#perikanan-empang-kepuh`, yang langsung membuka kartu itu. Link lama `/usaha#...` otomatis diarahkan ke sana.

## Deploy
Cloudflare (Workers & Pages) terhubung ke branch `main`; setiap push ter-deploy otomatis. Tidak ada build command.

- `wrangler.jsonc`: pengaturan Worker (nama harus sama dengan nama Worker di dashboard Cloudflare) dan halaman `404.html` untuk alamat yang tidak ada.
- `.assetsignore`: file repo yang tidak ikut dipublikasikan (README, `docs/`, `supabase/`, `worker/`).
- `sitemap.xml` dan `robots.txt`: untuk mesin pencari. Ganti alamatnya bila domain berubah.

## Lupa password admin
Halaman `/admin/` punya tautan **Lupa password?**. Agar tautan di email mengarah ke website (bukan `localhost`):
1. Supabase → **Authentication → URL Configuration**
2. **Site URL**: alamat website, mis. `https://bahteranusantara.web.id`
3. **Redirect URLs** → Add URL: `https://bahteranusantara.web.id/admin/`

Catatan email bawaan Supabase: hanya terkirim ke email anggota tim organisasi Supabase dan dibatasi ±2 email/jam.
Untuk admin lain, undang emailnya di **Organization → Team**, atau pasang SMTP sendiri (Authentication → Emails → SMTP Settings).
Alternatif tanpa email: Supabase → Authentication → Users → pilih user → atur password baru.

## Pratinjau link (WhatsApp/Facebook)
Gambar: `assets/og-image.jpg`. Alamat website untuk pratinjau diatur di setiap halaman (`og:url`, `og:image`); ganti bila domain berubah.
