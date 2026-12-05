-- =====================================================================
-- Skema database website BUM Desa Bahtera Nusantara
-- Cara pakai: Supabase Dashboard -> SQL Editor -> New query -> tempel semua -> Run
-- Aman dijalankan ulang (idempotent).
-- =====================================================================

-- ---------- Daftar email admin ----------
create table if not exists public.admin (
  email text primary key
);
alter table public.admin add column if not exists nama text;
alter table public.admin add column if not exists jabatan text;
alter table public.admin add column if not exists ditambahkan_oleh text;
alter table public.admin add column if not exists dibuat timestamptz default now();
alter table public.admin enable row level security;
-- Tidak ada policy tulis: daftar admin hanya bisa diubah lewat fungsi admin_tambah / admin_hapus
-- (di bagian "Kelola akun admin" di bawah), atau dari dashboard Supabase.

-- Fungsi pengecek: apakah user yang login termasuk admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Pengaturan situs (kontak, profil) ----------
create table if not exists public.pengaturan (
  kunci text primary key,          -- 'kontak' atau 'profil'
  nilai jsonb not null default '{}'::jsonb,
  diperbarui timestamptz not null default now()
);

-- ---------- Pengurus ----------
create table if not exists public.pengurus (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  jabatan text not null,
  foto_url text,
  urutan int not null default 0,
  dibuat timestamptz not null default now()
);

-- ---------- Berita ----------
create table if not exists public.berita (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  isi text not null default '',
  tanggal date not null default current_date,
  foto_url text,
  terbit boolean not null default false,
  dibuat timestamptz not null default now()
);

-- Format berita ala portal: rubrik, lead, byline, dateline, keterangan foto, tag
alter table public.berita add column if not exists kategori text not null default '';         -- rubrik, mis. 'Kegiatan', 'Pengumuman'
alter table public.berita add column if not exists ringkasan text not null default '';        -- lead / teras berita
alter table public.berita add column if not exists penulis text not null default '';
alter table public.berita add column if not exists editor text not null default '';
alter table public.berita add column if not exists lokasi text not null default '';           -- dateline, mis. 'Karang Bahagia'
alter table public.berita add column if not exists jam time;                                  -- jam terbit (WIB)
alter table public.berita add column if not exists foto_keterangan text not null default '';
alter table public.berita add column if not exists foto_kredit text not null default '';
alter table public.berita add column if not exists tag text[] not null default '{}';
alter table public.berita add column if not exists foto_lain jsonb not null default '[]'::jsonb;  -- foto tambahan: [{"url": "...", "keterangan": "..."}]

-- ---------- Galeri ----------
create table if not exists public.galeri (
  id uuid primary key default gen_random_uuid(),
  foto_url text not null,
  keterangan text not null default '',
  kategori text not null default 'umum' check (kategori in ('padi','ayam','ikan','umum')),
  dibuat timestamptz not null default now()
);

-- ---------- Dokumen transparansi ----------
create table if not exists public.dokumen (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  keterangan text not null default '',
  file_url text not null,
  urutan int not null default 0,
  dibuat timestamptz not null default now()
);

-- Kelompok & keterangan dokumen (legalitas: AD/ART, SK, NPWP, NIB, ...; keuangan; lainnya)
alter table public.dokumen add column if not exists kategori text not null default 'keuangan' check (kategori in ('legalitas','keuangan','lainnya'));
alter table public.dokumen add column if not exists jenis text not null default '';          -- mis. 'AD/ART', 'SK Pengurus', 'NPWP'
alter table public.dokumen add column if not exists nomor text not null default '';          -- nomor dokumen / surat
alter table public.dokumen add column if not exists tanggal_terbit date;

-- ---------- Unit usaha ----------
create table if not exists public.unit_usaha (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  status text not null default '',                -- label bebas, mis. 'Musim tanam 2026'
  status_jenis text not null default 'berjalan' check (status_jenis in ('berjalan','rintisan','rencana')),
  ikon text not null default 'umum',              -- padi, ayam, ikan, sayur, ternak, toko, umum
  foto_url text,
  ringkasan text not null default '',             -- teks pendek untuk kartu di Beranda
  deskripsi text not null default '',             -- teks lengkap di halaman Unit Usaha
  fakta jsonb not null default '[]'::jsonb,       -- [{"label":"Luas lahan","nilai":"1 ha"}]
  wa_pesan text not null default '',
  urutan int not null default 0,
  tampil boolean not null default true,
  dibuat timestamptz not null default now()
);

-- ---------- Hak akses Data API ----------
-- Diperlukan bila opsi "Automatically expose new tables" dimatikan saat membuat project.
-- Siapa boleh melihat/mengubah baris tetap diatur oleh RLS di bawah.
grant usage on schema public to anon, authenticated;
grant select on public.pengaturan, public.pengurus, public.berita, public.galeri, public.dokumen, public.unit_usaha to anon, authenticated;
grant insert, update, delete on public.pengaturan, public.pengurus, public.berita, public.galeri, public.dokumen, public.unit_usaha to authenticated;

-- ---------- Row Level Security ----------
alter table public.pengaturan enable row level security;
alter table public.pengurus   enable row level security;
alter table public.berita     enable row level security;
alter table public.galeri     enable row level security;
alter table public.dokumen    enable row level security;
alter table public.unit_usaha enable row level security;

do $$
declare t text;
begin
  foreach t in array array['pengaturan','pengurus','galeri','dokumen','unit_usaha'] loop
    execute format('drop policy if exists "baca publik" on public.%I', t);
    execute format('create policy "baca publik" on public.%I for select using (true)', t);
  end loop;
  foreach t in array array['pengaturan','pengurus','berita','galeri','dokumen','unit_usaha'] loop
    execute format('drop policy if exists "admin kelola" on public.%I', t);
    execute format('create policy "admin kelola" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Berita: tamu hanya melihat yang sudah terbit, admin melihat semua (termasuk draf)
drop policy if exists "baca publik" on public.berita;
create policy "baca publik" on public.berita for select using (terbit = true or public.is_admin());

-- ---------- Storage untuk foto & PDF ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 10485760)   -- maks 10 MB per file
on conflict (id) do update set public = true, file_size_limit = 10485760;

drop policy if exists "media admin tambah" on storage.objects;
drop policy if exists "media admin ubah"   on storage.objects;
drop policy if exists "media admin hapus"  on storage.objects;
create policy "media admin tambah" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy "media admin ubah" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin());
create policy "media admin hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ---------- Data awal ----------
insert into public.pengaturan (kunci, nilai) values
  ('kontak', jsonb_build_object(
      'wa', '081515112249',
      'email', 'bumdesabahteranusa@gmail.com',
      'alamat', '',
      'jam', '',
      'maps_embed', '',
      'sosmed', jsonb_build_array(jsonb_build_object('platform', 'instagram', 'url', 'https://www.instagram.com/bahtera.nusantara/')))),
  ('profil', jsonb_build_object(
      'sejarah', 'BUM Desa Bahtera Nusantara didirikan oleh Pemerintah Desa Karang Bahagia melalui Peraturan Desa Nomor 2 Tahun 2025.',
      'visi', '',
      'misi', jsonb_build_array(
        'Mengembangkan usaha berbasis potensi lokal: pertanian, peternakan, dan perikanan.',
        'Membuka lapangan kerja dan memberdayakan warga desa.',
        'Menyumbang Pendapatan Asli Desa secara transparan dan akuntabel.'),
      'npwp', '',
      'nib', ''))
on conflict (kunci) do nothing;

insert into public.pengurus (nama, jabatan, urutan)
select * from (values ('Caum','Penasihat (Kepala Desa)',1), ('Johandi','Direktur',2)) v(nama, jabatan, urutan)
where not exists (select 1 from public.pengurus);

insert into public.pengaturan (kunci, nilai) values
  ('transparansi', jsonb_build_object(
      'catatan', 'Isi angka sesuai laporan yang sudah disahkan.',
      'kolom', jsonb_build_array('Tahun 2025', 'Tahun 2026'),
      'baris', jsonb_build_array(
        jsonb_build_object('uraian','Penyertaan modal desa','nilai',jsonb_build_array('','') ,'tebal',false),
        jsonb_build_object('uraian','Pendapatan usaha','nilai',jsonb_build_array('',''),'tebal',false),
        jsonb_build_object('uraian','Biaya operasional','nilai',jsonb_build_array('',''),'tebal',false),
        jsonb_build_object('uraian','Kontribusi ke PADes','nilai',jsonb_build_array('',''),'tebal',true))))
on conflict (kunci) do nothing;

insert into public.unit_usaha (nama, status, status_jenis, ikon, ringkasan, deskripsi, fakta, wa_pesan, urutan)
select * from (values
  ('Pertanian Pangan', 'Berjalan', 'berjalan', 'padi',
   'Budi daya tanaman pangan di lahan desa untuk mencukupi kebutuhan warga.',
   'Unit pertanian mengelola lahan desa untuk budi daya tanaman pangan dengan cara yang efisien dan mudah diikuti petani setempat. Hasil panen diprioritaskan untuk kebutuhan warga dan pasar sekitar.',
   '[{"label":"Bidang","nilai":"Tanaman pangan"},{"label":"Lokasi","nilai":"Desa Karang Bahagia"}]'::jsonb,
   'Halo BUM Desa Bahtera Nusantara, saya ingin bertanya tentang hasil pertanian.', 1),
  ('Peternakan', 'Rintisan', 'rintisan', 'ayam',
   'Peternakan skala desa yang menghasilkan pangan bergizi sekaligus pupuk organik.',
   'Unit peternakan dirintis untuk menyediakan sumber protein yang terjangkau bagi warga. Limbah ternak diolah menjadi pupuk organik untuk mendukung pertanian desa.',
   '[{"label":"Hasil","nilai":"Telur & pupuk organik"}]'::jsonb,
   'Halo BUM Desa Bahtera Nusantara, saya ingin bertanya tentang hasil peternakan.', 2),
  ('Perikanan', 'Dalam pengusulan', 'rencana', 'ikan',
   'Rencana budi daya ikan air tawar untuk memperkuat pasokan protein desa.',
   'Unit perikanan disiapkan untuk budi daya ikan air tawar di lahan desa, sebagai sumber protein dan peluang usaha baru bagi warga.',
   '[{"label":"Komoditas","nilai":"Ikan air tawar"}]'::jsonb,
   'Halo BUM Desa Bahtera Nusantara, saya ingin bertanya tentang perikanan.', 3)
) v(nama, status, status_jenis, ikon, ringkasan, deskripsi, fakta, wa_pesan, urutan)
where not exists (select 1 from public.unit_usaha);

-- ---------- Admin ----------
-- Admin pertama (hanya dimasukkan bila daftar admin masih kosong). Admin berikutnya
-- ditambahkan dari halaman admin, menu "🔑 Akun Admin".
insert into public.admin (email, nama)
select 'bahteranusantara9@gmail.com', 'Admin BUM Desa'
where not exists (select 1 from public.admin);

-- ---------- Lokasi usaha & wadah budidaya (kolam / kandang / petak) ----------
-- Sebutan per unit usaha, mis. Perikanan: "Kolam" + "Jenis ikan"; Peternakan: "Kandang" + "Jenis ternak".
alter table public.unit_usaha add column if not exists istilah text not null default 'Kolam';
alter table public.unit_usaha add column if not exists label_komoditas text not null default 'Jenis ikan';

create table if not exists public.lokasi (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.unit_usaha(id) on delete cascade,
  nama text not null,                             -- mis. 'Lokasi Pulo Bambu'
  pengelola text not null default '',             -- nama pengelola / kelompok
  status text not null default '',                -- label bebas, mis. 'Aktif', 'Persiapan', 'Panen'
  status_jenis text not null default 'berjalan' check (status_jenis in ('berjalan','rintisan','rencana')),
  foto_url text,
  maps text not null default '',                  -- link Google Maps, koordinat, atau kode sematan
  keterangan text not null default '',
  urutan int not null default 0,
  tampil boolean not null default true,
  dibuat timestamptz not null default now()
);
create index if not exists lokasi_unit_idx on public.lokasi(unit_id);

create table if not exists public.wadah (
  id uuid primary key default gen_random_uuid(),
  lokasi_id uuid not null references public.lokasi(id) on delete cascade,
  nama text not null default '',                  -- mis. 'Kolam 1'
  jenis text not null default '',                 -- mis. Tanah, Terpal, Bioflok, RAS
  ukuran text not null default '',                -- mis. '3 x 4 m', 'Ø 2 m'
  metode text not null default '',                -- metode budidaya
  komoditas text not null default '',             -- mis. jenis ikan
  urutan int not null default 0,
  dibuat timestamptz not null default now()
);
create index if not exists wadah_lokasi_idx on public.wadah(lokasi_id);
-- Estimasi panen per wadah
alter table public.wadah add column if not exists estimasi_kg numeric check (estimasi_kg is null or estimasi_kg >= 0);
alter table public.wadah add column if not exists estimasi_panen date;

grant select on public.lokasi, public.wadah to anon, authenticated;
grant insert, update, delete on public.lokasi, public.wadah to authenticated;
alter table public.lokasi enable row level security;
alter table public.wadah  enable row level security;

drop policy if exists "baca publik" on public.lokasi;
create policy "baca publik" on public.lokasi for select using (tampil = true or public.is_admin());
drop policy if exists "baca publik" on public.wadah;
create policy "baca publik" on public.wadah for select using (
  exists (select 1 from public.lokasi l where l.id = lokasi_id and (l.tampil = true or public.is_admin())));
drop policy if exists "admin kelola" on public.lokasi;
create policy "admin kelola" on public.lokasi for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin kelola" on public.wadah;
create policy "admin kelola" on public.wadah for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Surat keluar (khusus admin; TIDAK bisa dibaca publik) ----------
create table if not exists public.surat (
  id uuid primary key default gen_random_uuid(),
  jenis text not null default 'umum',              -- undangan, permohonan, pemberitahuan, tugas, keterangan, umum
  nomor text not null default '',
  nomor_urut int,
  tanggal date not null default current_date,
  tempat text not null default '',                 -- kota penanda tanggal surat
  sifat text not null default 'Biasa',
  lampiran text not null default '-',
  perihal text not null default '',
  kepada text not null default '',
  isi text not null default '',
  acara jsonb not null default '{}'::jsonb,        -- undangan: {hari_tanggal, waktu, tempat, acara}
  penutup text not null default '',
  ttd_nama text not null default '',
  ttd_jabatan text not null default '',
  mengetahui_nama text not null default '',
  mengetahui_jabatan text not null default '',
  tembusan text not null default '',
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now()
);
create index if not exists surat_tanggal_idx on public.surat(tanggal);
revoke all on public.surat from anon;
grant select, insert, update, delete on public.surat to authenticated;
alter table public.surat enable row level security;
drop policy if exists "admin kelola" on public.surat;
create policy "admin kelola" on public.surat for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Segarkan cache skema Data API agar tabel baru langsung dikenali
-- ---------- Kelola akun admin dari halaman admin ----------
-- Admin yang sudah login dapat: melihat daftar admin, menambah admin (sekaligus membuat akun
-- login dengan password sementara), mengatur ulang password admin lain, dan mencabut akses.
-- Semua fungsi memeriksa is_admin() lebih dulu; pengunjung biasa tidak bisa memakainya.
create extension if not exists pgcrypto with schema extensions;

drop policy if exists "admin baca" on public.admin;
create policy "admin baca" on public.admin for select to authenticated using (public.is_admin());
revoke all on public.admin from anon;
grant select on public.admin to authenticated;

create or replace function public.admin_tambah(p_email text, p_nama text default null, p_jabatan text default null, p_password text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_uid uuid;
  v_baru boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh menambah admin.' using errcode = '42501';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Alamat email tidak valid.';
  end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is null then
    -- Belum punya akun login: buat akun yang langsung aktif (tanpa email konfirmasi)
    if length(coalesce(p_password, '')) < 8 then
      raise exception 'Password sementara minimal 8 karakter.';
    end if;
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('nama', nullif(trim(coalesce(p_nama, '')), '')),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid,
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now());
    v_baru := true;
  end if;

  insert into public.admin (email, nama, jabatan, ditambahkan_oleh)
  values (v_email, nullif(trim(coalesce(p_nama, '')), ''), nullif(trim(coalesce(p_jabatan, '')), ''), lower(auth.jwt() ->> 'email'))
  on conflict (email) do update
    set nama = coalesce(excluded.nama, public.admin.nama),
        jabatan = coalesce(excluded.jabatan, public.admin.jabatan);

  return jsonb_build_object('email', v_email, 'akun_baru', v_baru);
end;
$$;

create or replace function public.admin_atur_password(p_email text, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengatur password.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.admin where lower(email) = v_email) then
    raise exception 'Email ini bukan admin.';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Password minimal 8 karakter.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where lower(email) = v_email;
  if not found then
    raise exception 'Akun login untuk email ini belum ada. Tambahkan ulang dengan password sementara.';
  end if;
end;
$$;

create or replace function public.admin_hapus(p_email text, p_hapus_akun boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh mencabut akses admin.' using errcode = '42501';
  end if;
  if v_email = lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'Anda tidak bisa mencabut akses akun Anda sendiri.';
  end if;
  if (select count(*) from public.admin) <= 1 then
    raise exception 'Harus tersisa minimal satu admin.';
  end if;
  delete from public.admin where lower(email) = v_email;
  if p_hapus_akun then
    -- Akun login ikut dihapus (sesi & identitasnya terhapus otomatis)
    delete from auth.users where lower(email) = v_email;
  end if;
end;
$$;

revoke all on function public.admin_tambah(text, text, text, text) from public, anon;
revoke all on function public.admin_atur_password(text, text) from public, anon;
revoke all on function public.admin_hapus(text, boolean) from public, anon;
grant execute on function public.admin_tambah(text, text, text, text) to authenticated;
grant execute on function public.admin_atur_password(text, text) to authenticated;
grant execute on function public.admin_hapus(text, boolean) to authenticated;

notify pgrst, 'reload schema';
