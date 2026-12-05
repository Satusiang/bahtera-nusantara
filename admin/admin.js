import { getClient, isConfigured, esc, safeUrl, tanggalID, waLocal, IKON, SOSMED, platformDari, linkSosmed } from '../js/sb.js';
import { pasangSurat } from './surat.js';

const $ = (s) => document.querySelector(s);
const BUCKET = 'media';
let sb;

// ---------- utilitas ----------
function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (isErr ? ' err' : '');
  t.style.display = 'block';
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.style.display = 'none'), isErr ? 6000 : 3000);
}

function show(view) {
  ['noconfig', 'login', 'forgot', 'reset', 'denied', 'app'].forEach(v => { $('#v-' + v).hidden = v !== view; });
}

async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Menyimpan…';
  try { await fn(); }
  catch (e) { console.error(e); toast('Gagal: ' + (e.message || e), true); }
  finally { btn.disabled = false; btn.textContent = label; }
}

function check({ error, data }) {
  if (error) throw new Error(error.message);
  return data;
}

// ---------- berkas dari HP ----------
// Di HP (terutama Android), foto yang dipilih dari Google Foto / penyimpanan awan kadang
// tidak bisa dibaca lagi beberapa saat setelah dipilih. Karena itu isinya disalin ke memori
// tepat saat dipilih, dan salinan itulah yang nanti diunggah.
const MAKS_MB = 10;
const TIPE_DARI_EKSTENSI = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf' };
const tebakTipe = nama => TIPE_DARI_EKSTENSI[String(nama).split('.').pop().toLowerCase()] || '';
const salinanBerkas = new WeakMap();

document.addEventListener('change', e => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
  const janji = Promise.all([...input.files].map(async f => {
    try {
      const isi = await f.arrayBuffer();
      return new File([isi], f.name, { type: f.type || tebakTipe(f.name), lastModified: f.lastModified });
    } catch {
      throw new Error(`File "${f.name}" tidak bisa dibaca. Coba pilih lewat menu "File" atau "Galeri" (bukan Google Foto), atau simpan dulu fotonya ke memori HP.`);
    }
  }));
  salinanBerkas.set(input, janji);
  janji.catch(err => toast(err.message, true));
}, true);

// Ambil berkas yang dipilih di sebuah input (salinan yang aman dibaca)
async function berkas(input) {
  if (!input.files.length) return [];
  return (await salinanBerkas.get(input)) ?? [...input.files];
}

async function dekodeGambar(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* coba cara lain */ }
  }
  return await new Promise((res, rej) => {
    const url = URL.createObjectURL(blob);
    const i = new Image();
    i.onload = () => { URL.revokeObjectURL(url); res(i); };
    i.onerror = () => { URL.revokeObjectURL(url); rej(new Error('dekode')); };
    i.src = url;
  });
}

// Kecilkan foto di browser sebelum diunggah (sisi terpanjang maks 1600 px, JPEG).
// Bila browser tidak sanggup memprosesnya (foto sangat besar / memori HP penuh),
// foto diunggah apa adanya selama tidak lebih dari 10 MB.
async function kompres(file, maxW = 1600, quality = 0.82) {
  if (file.type === 'image/gif') return file;
  const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
  let img;
  try { img = await dekodeGambar(file); }
  catch {
    if (heic) throw new Error('Format foto HEIC belum bisa diproses di browser ini. Ubah format kamera ke JPG ("Paling kompatibel"), atau kirim fotonya ke diri sendiri lewat WhatsApp lalu simpan.');
    if (file.size <= MAKS_MB * 1024 * 1024) return file;
    throw new Error(`Foto terlalu besar untuk diproses (${(file.size / 1048576).toFixed(1)} MB). Pilih foto lain atau perkecil dulu (maks ${MAKS_MB} MB).`);
  }
  const w = img.width, h = img.height;
  const scale = Math.min(1, maxW / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  const hasil = await new Promise(res => c.toBlob(b => res(b), 'image/jpeg', quality));
  if (hasil) return hasil;
  if (!heic && file.size <= MAKS_MB * 1024 * 1024) return file;
  throw new Error('Foto tidak bisa diproses. Coba foto lain.');
}

async function unggah(file, folder, { image = true } = {}) {
  const blob = image ? await kompres(file) : file;
  const type = blob.type || file.type || tebakTipe(file.name) || (image ? 'image/jpeg' : 'application/octet-stream');
  const ext = image
    ? ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[type] || 'jpg')
    : (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (blob.size > MAKS_MB * 1024 * 1024) throw new Error(`Ukuran file lebih dari ${MAKS_MB} MB.`);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  check(await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, upsert: false }));
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

async function hapusFile(url) {
  const m = String(url || '').match(/\/object\/public\/media\/(.+)$/);
  if (!m) return;
  try { await sb.storage.from(BUCKET).remove([decodeURIComponent(m[1])]); } catch { /* abaikan */ }
}

function previewFile(input, box) {
  input.addEventListener('change', () => {
    const f = input.files[0];
    box.innerHTML = f ? `<img src="${URL.createObjectURL(f)}" alt="">` : '';
  });
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// ---------- tab ----------
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(t => { t.hidden = t.id !== 't-' + b.dataset.tab; });
}));

// ================= BERITA =================
let beritaCache = [];
let beritaPortal = true; // kolom rubrik/lead/penulis/... sudah ada di database
const ingatPenulis = () => { try { return localStorage.getItem('bumdes-penulis') || ''; } catch { return ''; } };
const simpanPenulis = v => { try { localStorage.setItem('bumdes-penulis', v); } catch { /* abaikan */ } };
const keTag = t => t.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean).slice(0, 12);
const MAKS_FOTO_BERITA = 20;
let beritaFotoLain = true;   // kolom foto_lain sudah ada di database
let fotoBerita = [];         // [{ url, file, pratinjau, ket }] — foto pertama = foto utama
let fotoAwal = [];           // url foto saat mulai mengedit (untuk menghapus yang dibuang)

function gambarFotoBerita() {
  const el = $('#b-foto-list');
  $('#b-foto-jumlah').textContent = fotoBerita.length ? `· ${fotoBerita.length} foto` : '';
  el.innerHTML = fotoBerita.length ? fotoBerita.map((f, i) => `
    <div class="foto-item">
      <img src="${esc(f.pratinjau || safeUrl(f.url))}" alt="">
      <div class="fi-body">
        <div class="fi-atas">${i === 0 ? '<span class="badge on">Foto utama</span>' : `Foto ${i + 1}`}${f.file ? ' · belum diunggah' : ''}</div>
        <input type="text" data-i="${i}" value="${esc(f.ket)}" maxlength="200" placeholder="Keterangan foto, mis. Warga ikut memanen nila." aria-label="Keterangan foto ${i + 1}">
        <div class="fi-acts">
          <button type="button" data-aksi="naik" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Pindah ke atas">↑</button>
          <button type="button" data-aksi="turun" data-i="${i}" ${i === fotoBerita.length - 1 ? 'disabled' : ''} aria-label="Pindah ke bawah">↓</button>
          ${i ? `<button type="button" data-aksi="utama" data-i="${i}">Jadikan utama</button>` : ''}
          <button type="button" class="hapus" data-aksi="hapus" data-i="${i}">Hapus</button>
        </div>
      </div>
    </div>`).join('') : '<p class="empty">Belum ada foto.</p>';
}
$('#b-foto-list').addEventListener('input', e => {
  const i = e.target.dataset.i;
  if (i !== undefined) fotoBerita[+i].ket = e.target.value;
});
$('#b-foto-list').addEventListener('click', e => {
  const t = e.target.closest('button[data-aksi]');
  if (!t) return;
  const i = +t.dataset.i;
  const pindah = (a, b) => { [fotoBerita[a], fotoBerita[b]] = [fotoBerita[b], fotoBerita[a]]; };
  if (t.dataset.aksi === 'naik' && i > 0) pindah(i, i - 1);
  if (t.dataset.aksi === 'turun' && i < fotoBerita.length - 1) pindah(i, i + 1);
  if (t.dataset.aksi === 'utama') fotoBerita.unshift(...fotoBerita.splice(i, 1));
  if (t.dataset.aksi === 'hapus') fotoBerita.splice(i, 1);
  gambarFotoBerita();
});
$('#b-foto').addEventListener('change', async e => {
  const input = e.target;
  let files;
  try { files = await berkas(input); } catch (err) { toast(err.message, true); return; }
  const muat = MAKS_FOTO_BERITA - fotoBerita.length;
  if (files.length > muat) toast(`Maksimal ${MAKS_FOTO_BERITA} foto per berita. ${files.length - Math.max(0, muat)} foto tidak ditambahkan.`, true);
  files.slice(0, Math.max(0, muat)).forEach(f => fotoBerita.push({ url: '', file: f, pratinjau: URL.createObjectURL(f), ket: '' }));
  input.value = '';
  gambarFotoBerita();
});

function resetBerita() {
  $('#f-berita').reset();
  $('#b-id').value = '';
  $('#b-tanggal').value = today();
  $('#b-lokasi').value = 'Karang Bahagia';
  $('#b-penulis').value = ingatPenulis();
  fotoBerita = [];
  fotoAwal = [];
  gambarFotoBerita();
  $('#berita-title').textContent = 'Tulis berita baru';
}
async function muatBerita() {
  beritaCache = check(await sb.from('berita').select('*').order('tanggal', { ascending: false }).order('dibuat', { ascending: false }));
  const uji = await sb.from('berita').select('kategori').limit(1);
  beritaPortal = !uji.error;
  const ujiFoto = await sb.from('berita').select('foto_lain').limit(1);
  beritaFotoLain = !ujiFoto.error;
  $('#b-err').textContent = !beritaPortal ?
    'Kolom rubrik, lead, penulis, dll. belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor), lalu muat ulang halaman ini. Sementara itu hanya judul, tanggal, isi, dan foto yang tersimpan.' :
    (beritaFotoLain ? '' : 'Kolom foto tambahan belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase, lalu muat ulang halaman ini. Sementara itu hanya 1 foto per berita yang bisa disimpan.');
  $('#l-berita').innerHTML = beritaCache.length ? beritaCache.map(b => `
    <div class="item">
      ${safeUrl(b.foto_url) ? `<img src="${esc(b.foto_url)}" alt="">` : '<span class="noimg"></span>'}
      <div class="meta"><b>${esc(b.judul)}</b>
        <small>${esc([b.kategori, tanggalID(b.tanggal), b.penulis].filter(Boolean).join(' · '))}</small>
        <span class="badge ${b.terbit ? 'on' : 'off'}">${b.terbit ? 'Terbit' : 'Draf'}</span></div>
      <div class="acts">
        <a class="btn alt small" href="../berita.html?id=${encodeURIComponent(b.id)}" target="_blank" rel="noopener">Lihat</a>
        <button class="btn alt small" data-edit="${b.id}">Edit</button>
        <button class="btn danger small" data-del="${b.id}">Hapus</button>
      </div>
    </div>`).join('') : '<p class="empty">Belum ada berita.</p>';
}
$('#l-berita').addEventListener('click', async e => {
  const id = e.target.dataset.edit || e.target.dataset.del;
  const b = beritaCache.find(x => x.id === id);
  if (!b) return;
  if (e.target.dataset.edit) {
    $('#b-id').value = b.id;
    $('#b-judul').value = b.judul;
    $('#b-tanggal').value = b.tanggal;
    $('#b-jam').value = b.jam ? String(b.jam).slice(0, 5) : '';
    $('#b-kategori').value = b.kategori || '';
    $('#b-ringkasan').value = b.ringkasan || '';
    $('#b-lokasi').value = b.lokasi || '';
    $('#b-penulis').value = b.penulis || '';
    $('#b-editor').value = b.editor || '';
    $('#b-isi').value = b.isi || '';
    $('#b-fotokredit').value = b.foto_kredit || '';
    $('#b-tag').value = (Array.isArray(b.tag) ? b.tag : []).join(', ');
    $('#b-terbit').checked = b.terbit;
    $('#b-foto').value = '';
    fotoBerita = [];
    if (safeUrl(b.foto_url)) fotoBerita.push({ url: b.foto_url, ket: b.foto_keterangan || '' });
    (Array.isArray(b.foto_lain) ? b.foto_lain : []).forEach(x => { if (safeUrl(x?.url)) fotoBerita.push({ url: x.url, ket: x.keterangan || '' }); });
    fotoAwal = fotoBerita.map(f => f.url);
    gambarFotoBerita();
    $('#berita-title').textContent = 'Edit berita';
    $('#f-berita').scrollIntoView({ behavior: 'smooth' });
  } else if (confirm(`Hapus berita "${b.judul}"?`)) {
    await busy(e.target, async () => {
      check(await sb.from('berita').delete().eq('id', b.id));
      await hapusFile(b.foto_url);
      toast('Berita dihapus');
      if ($('#b-id').value === b.id) resetBerita();
      await muatBerita();
    });
  }
});
$('#b-reset').addEventListener('click', resetBerita);
$('#f-berita').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-berita button[type=submit]'), async () => {
    const id = $('#b-id').value;
    const lama = beritaCache.find(x => x.id === id);
    const row = {
      judul: $('#b-judul').value.trim(),
      tanggal: $('#b-tanggal').value,
      isi: $('#b-isi').value,
      terbit: $('#b-terbit').checked,
    };
    if (beritaPortal) {
      Object.assign(row, {
        kategori: $('#b-kategori').value.trim(),
        ringkasan: $('#b-ringkasan').value.trim(),
        lokasi: $('#b-lokasi').value.trim(),
        penulis: $('#b-penulis').value.trim(),
        editor: $('#b-editor').value.trim(),
        jam: $('#b-jam').value || null,
        foto_kredit: $('#b-fotokredit').value.trim(),
        tag: keTag($('#b-tag').value),
      });
    }
    if (fotoBerita.length > 1 && !beritaFotoLain) throw new Error('Kolom foto tambahan belum ada di database. Jalankan ulang supabase/schema.sql, atau simpan dengan 1 foto saja.');
    // Unggah foto baru satu per satu (sudah dikecilkan otomatis)
    const tombol = e.submitter || $('#f-berita button[type=submit]');
    const baru = fotoBerita.filter(f => f.file);
    for (let i = 0; i < baru.length; i++) {
      tombol.textContent = `Mengunggah foto ${i + 1} dari ${baru.length}…`;
      baru[i].url = await unggah(baru[i].file, 'berita');
      baru[i].file = null;
    }
    tombol.textContent = 'Menyimpan…';
    const daftar = fotoBerita.map(f => ({ url: f.url, keterangan: (f.ket || '').trim() }));
    row.foto_url = daftar[0]?.url || null;
    if (beritaPortal) row.foto_keterangan = daftar[0]?.keterangan || '';
    if (beritaFotoLain) row.foto_lain = daftar.slice(1);
    if (id) check(await sb.from('berita').update(row).eq('id', id));
    else check(await sb.from('berita').insert(row));
    // Hapus dari penyimpanan foto yang dibuang saat mengedit
    const dipakai = new Set(daftar.map(x => x.url));
    for (const url of fotoAwal) if (!dipakai.has(url)) await hapusFile(url);
    if (row.penulis) simpanPenulis(row.penulis);
    toast(id ? 'Berita diperbarui' : 'Berita disimpan');
    resetBerita();
    await muatBerita();
  });
});

// ================= GALERI =================
let galeriCache = [];
const KAT = ['umum', 'padi', 'ayam', 'ikan'];
async function muatGaleri() {
  galeriCache = check(await sb.from('galeri').select('*').order('dibuat', { ascending: false }));
  $('#l-galeri').innerHTML = galeriCache.length ? galeriCache.map(g => `
    <div class="gal-item" data-id="${g.id}">
      <img src="${esc(safeUrl(g.foto_url))}" alt="" loading="lazy">
      <div class="f">
        <input value="${esc(g.keterangan)}" maxlength="140" placeholder="Keterangan" data-k="ket">
        <select data-k="kat">${KAT.map(k => `<option value="${k}" ${k === g.kategori ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select>
        <div class="acts">
          <button class="btn alt small" data-save>Simpan</button>
          <button class="btn danger small" data-del>Hapus</button>
        </div>
      </div>
    </div>`).join('') : '<p class="empty">Belum ada foto.</p>';
}
$('#l-galeri').addEventListener('click', async e => {
  const card = e.target.closest('.gal-item');
  if (!card) return;
  const g = galeriCache.find(x => x.id === card.dataset.id);
  if (e.target.hasAttribute('data-save')) {
    await busy(e.target, async () => {
      check(await sb.from('galeri').update({
        keterangan: card.querySelector('[data-k=ket]').value.trim(),
        kategori: card.querySelector('[data-k=kat]').value,
      }).eq('id', g.id));
      toast('Foto diperbarui');
    });
  } else if (e.target.hasAttribute('data-del') && confirm('Hapus foto ini dari galeri?')) {
    await busy(e.target, async () => {
      check(await sb.from('galeri').delete().eq('id', g.id));
      await hapusFile(g.foto_url);
      toast('Foto dihapus');
      await muatGaleri();
    });
  }
});
$('#f-galeri').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-galeri button[type=submit]'), async () => {
    const files = await berkas($('#g-files'));
    const prog = $('#g-progress');
    for (let i = 0; i < files.length; i++) {
      prog.textContent = `Mengunggah ${i + 1} dari ${files.length}…`;
      const url = await unggah(files[i], 'galeri');
      check(await sb.from('galeri').insert({ foto_url: url, kategori: $('#g-kat').value, keterangan: $('#g-ket').value.trim() }));
    }
    prog.textContent = '';
    $('#f-galeri').reset();
    toast(`${files.length} foto diunggah`);
    await muatGaleri();
  });
});

// ================= LOKASI (kolam / kandang / petak) =================
let lokasiCache = [];
let wadahRows = [];
let lokasiSiap = true;
const WADAH_KOSONG = () => ({ nama: '', jenis: '', ukuran: '', metode: '', komoditas: '', estimasi_kg: '', estimasi_panen: '' });

const unitTerpilih = () => unitCache.find(u => u.id === $('#lk-unit').value);
const istilahDari = u => (u?.istilah || 'Kolam').trim() || 'Kolam';
const labelKomDari = u => (u?.label_komoditas || 'Jenis ikan').trim() || 'Jenis ikan';

function isiPilihanUnit() {
  const sel = $('#lk-unit');
  const kini = sel.value;
  sel.innerHTML = unitCache.length
    ? unitCache.map(u => `<option value="${esc(u.id)}">${esc(u.nama)}</option>`).join('')
    : '<option value="">Tambahkan unit usaha dulu</option>';
  if (kini && unitCache.some(u => u.id === kini)) sel.value = kini;
  else {
    const ikan = unitCache.find(u => u.ikon === 'ikan' || /ikan/i.test(u.nama));
    if (ikan) sel.value = ikan.id;
  }
  gambarWadah();
}

function gambarWadah() {
  const u = unitTerpilih();
  const ist = istilahDari(u), kecil = ist.toLowerCase(), kom = labelKomDari(u);
  $('#lk-wadah-judul').textContent = `Daftar ${kecil}`;
  $('#lk-wadah-jumlah').textContent = `· ${wadahRows.length} ${kecil}`;
  $('#lk-tambah').textContent = `+ Tambah ${kecil}`;
  const sel = (i, f, extra = '') => `<input type="text" data-i="${i}" data-f="${f}" value="${esc(wadahRows[i][f])}" ${extra}>`;
  $('#lk-wadah').innerHTML = `<thead><tr><th>Nama</th><th>Jenis ${esc(kecil)}</th><th>Ukuran</th><th>Metode budidaya</th><th>${esc(kom)}</th><th>Estimasi panen (kg)</th><th>Perkiraan tanggal panen</th><th></th></tr></thead>
    <tbody>${wadahRows.length ? wadahRows.map((w, i) => `<tr>
      <td data-label="Nama">${sel(i, 'nama', `placeholder="${esc(ist)} ${i + 1}" aria-label="Nama ${esc(kecil)} ${i + 1}"`)}</td>
      <td data-label="Jenis ${esc(kecil)}">${sel(i, 'jenis', `list="dl-jenis" placeholder="mis. Terpal" aria-label="Jenis ${esc(kecil)} ${i + 1}"`)}</td>
      <td data-label="Ukuran">${sel(i, 'ukuran', `placeholder="mis. 3 x 4 m" aria-label="Ukuran ${esc(kecil)} ${i + 1}"`)}</td>
      <td data-label="Metode budidaya">${sel(i, 'metode', `list="dl-metode" placeholder="mis. Bioflok" aria-label="Metode budidaya ${esc(kecil)} ${i + 1}"`)}</td>
      <td data-label="${esc(kom)}">${sel(i, 'komoditas', `list="dl-komoditas" placeholder="mis. Lele" aria-label="${esc(kom)} ${esc(kecil)} ${i + 1}"`)}</td>
      <td data-label="Estimasi panen (kg)"><input type="text" inputmode="decimal" data-i="${i}" data-f="estimasi_kg" value="${esc(w.estimasi_kg ?? '')}" placeholder="mis. 150" aria-label="Estimasi panen ${esc(kecil)} ${i + 1} dalam kg"></td>
      <td data-label="Perkiraan tanggal panen"><input type="date" data-i="${i}" data-f="estimasi_panen" value="${esc(w.estimasi_panen ?? '')}" aria-label="Perkiraan tanggal panen ${esc(kecil)} ${i + 1}"></td>
      <td class="hapus"><button type="button" class="x" title="Hapus baris" aria-label="Hapus ${esc(kecil)} ${i + 1}" data-del="${i}">× Hapus</button></td>
    </tr>`).join('') : `<tr><td colspan="8" class="muted">Belum ada ${esc(kecil)}. Klik "+ Tambah ${esc(kecil)}".</td></tr>`}</tbody>`;
}

$('#lk-unit').addEventListener('change', gambarWadah);
$('#lk-wadah').addEventListener('input', e => {
  const { i, f } = e.target.dataset;
  if (i !== undefined && f) wadahRows[+i][f] = e.target.value;
});
$('#lk-wadah').addEventListener('click', e => {
  if (e.target.dataset.del === undefined) return;
  wadahRows.splice(+e.target.dataset.del, 1);
  gambarWadah();
});
$('#lk-tambah').addEventListener('click', () => {
  wadahRows.push(WADAH_KOSONG());
  gambarWadah();
  $(`#lk-wadah input[data-i="${wadahRows.length - 1}"][data-f="nama"]`)?.focus();
});
$('#lk-salin').addEventListener('click', () => {
  const akhir = wadahRows[wadahRows.length - 1];
  wadahRows.push(akhir ? { ...akhir, nama: '' } : WADAH_KOSONG());
  gambarWadah();
});

const angkaAtauNull = v => {
  const t = String(v ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  if (isNaN(n) || n < 0) throw new Error(`Estimasi panen "${v}" bukan angka yang valid.`);
  return n;
};

function resetLokasi() {
  $('#f-lokasi').reset();
  $('#lk-id').value = '';
  $('#lk-preview').innerHTML = '';
  $('#lk-hapusfoto-wrap').hidden = true;
  $('#lokasi-title').textContent = 'Tambah lokasi';
  wadahRows = [WADAH_KOSONG()];
  isiPilihanUnit();
}

async function muatLokasi() {
  const res = await sb.from('lokasi').select('*, wadah(*)').order('urutan').order('dibuat');
  lokasiSiap = !res.error;
  $('#lk-err').textContent = lokasiSiap ? '' :
    'Tabel lokasi belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor), lalu muat ulang halaman ini.';
  lokasiCache = res.error ? [] : (res.data || []);
  if (!wadahRows.length && !$('#lk-id').value) wadahRows = [WADAH_KOSONG()];
  gambarWadah();
  gambarDaftarLokasi();
}

function gambarDaftarLokasi() {
  const el = $('#l-lokasi');
  if (!lokasiSiap) { el.innerHTML = '<p class="empty">Belum bisa dimuat (lihat pesan di atas).</p>'; return; }
  if (!lokasiCache.length) { el.innerHTML = '<p class="empty">Belum ada lokasi.</p>'; return; }
  const grup = unitCache.map(u => [u, lokasiCache.filter(l => l.unit_id === u.id)]).filter(([, ls]) => ls.length);
  el.innerHTML = grup.map(([u, ls]) => `<div class="grup-unit">${esc(u.nama)}</div>` + ls.map(l => {
    const n = (l.wadah || []).length;
    return `<div class="item">
      ${safeUrl(l.foto_url) ? `<img src="${esc(l.foto_url)}" alt="">` : '<span class="noimg"></span>'}
      <div class="meta"><b>${esc(l.nama)}</b>
        <small><span class="status-dot" style="background:${JENIS_WARNA[l.status_jenis] || '#999'}"></span>${n} ${esc(istilahDari(u).toLowerCase())}${l.status ? ' · ' + esc(l.status) : ''} · urutan ${l.urutan}</small>
        <span class="badge ${l.tampil ? 'on' : 'off'}">${l.tampil ? 'Tampil' : 'Disembunyikan'}</span></div>
      <div class="acts">
        <button class="btn alt small" data-edit="${l.id}">Edit</button>
        <button class="btn danger small" data-del="${l.id}">Hapus</button>
      </div></div>`;
  }).join('')).join('');
}

$('#l-lokasi').addEventListener('click', async e => {
  const id = e.target.dataset.edit || e.target.dataset.del;
  const l = lokasiCache.find(x => x.id === id);
  if (!l) return;
  if (e.target.dataset.edit) {
    $('#lk-id').value = l.id;
    $('#lk-unit').value = l.unit_id;
    $('#lk-nama').value = l.nama;
    $('#lk-pengelola').value = l.pengelola || '';
    $('#lk-status').value = l.status || '';
    $('#lk-jenis').value = l.status_jenis || 'berjalan';
    $('#lk-maps').value = l.maps || '';
    $('#lk-ket').value = l.keterangan || '';
    $('#lk-urutan').value = l.urutan;
    $('#lk-tampil').checked = l.tampil;
    $('#lk-foto').value = '';
    $('#lk-hapusfoto').checked = false;
    $('#lk-hapusfoto-wrap').hidden = !l.foto_url;
    $('#lk-preview').innerHTML = safeUrl(l.foto_url) ? `<img src="${esc(l.foto_url)}" alt="">` : '';
    wadahRows = [...(l.wadah || [])]
      .sort((a, b) => (a.urutan - b.urutan) || String(a.dibuat).localeCompare(String(b.dibuat)))
      .map(w => ({ nama: w.nama || '', jenis: w.jenis || '', ukuran: w.ukuran || '', metode: w.metode || '', komoditas: w.komoditas || '',
        estimasi_kg: w.estimasi_kg ?? '', estimasi_panen: w.estimasi_panen || '' }));
    gambarWadah();
    $('#lokasi-title').textContent = `Edit lokasi: ${l.nama}`;
    $('#f-lokasi').scrollIntoView({ behavior: 'smooth' });
  } else if (confirm(`Hapus lokasi "${l.nama}" beserta seluruh daftar ${istilahDari(unitCache.find(u => u.id === l.unit_id)).toLowerCase()}-nya?`)) {
    await busy(e.target, async () => {
      check(await sb.from('lokasi').delete().eq('id', l.id));
      await hapusFile(l.foto_url);
      toast('Lokasi dihapus');
      if ($('#lk-id').value === l.id) resetLokasi();
      await muatLokasi();
    });
  }
});
$('#lk-reset').addEventListener('click', resetLokasi);
previewFile($('#lk-foto'), $('#lk-preview'));
$('#f-lokasi').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-lokasi button[type=submit]'), async () => {
    if (!lokasiSiap) throw new Error('Tabel lokasi belum ada. Jalankan ulang supabase/schema.sql di Supabase.');
    if (!$('#lk-unit').value) throw new Error('Pilih unit usaha.');
    const id = $('#lk-id').value;
    const lama = lokasiCache.find(x => x.id === id);
    const row = {
      unit_id: $('#lk-unit').value,
      nama: $('#lk-nama').value.trim(),
      pengelola: $('#lk-pengelola').value.trim(),
      status: $('#lk-status').value.trim(),
      status_jenis: $('#lk-jenis').value,
      maps: $('#lk-maps').value.trim(),
      keterangan: $('#lk-ket').value.trim(),
      urutan: parseInt($('#lk-urutan').value, 10) || 0,
      tampil: $('#lk-tampil').checked,
    };
    const [f] = await berkas($('#lk-foto'));
    let fotoLamaDibuang = false;
    if (f) { row.foto_url = await unggah(f, 'lokasi'); fotoLamaDibuang = true; }
    else if ($('#lk-hapusfoto').checked) { row.foto_url = null; fotoLamaDibuang = true; }

    let lokasiId = id;
    if (id) check(await sb.from('lokasi').update(row).eq('id', id));
    else lokasiId = check(await sb.from('lokasi').insert(row).select('id').single()).id;

    // Daftar kolam: simpan yang baru dulu, baru hapus yang lama (data lama aman bila simpan gagal)
    const baru = wadahRows
      .filter(w => Object.values(w).some(v => String(v || '').trim()))
      .map((w, i) => ({
        lokasi_id: lokasiId, urutan: i,
        nama: w.nama.trim(), jenis: w.jenis.trim(), ukuran: w.ukuran.trim(),
        metode: w.metode.trim(), komoditas: w.komoditas.trim(),
        estimasi_kg: angkaAtauNull(w.estimasi_kg),
        estimasi_panen: w.estimasi_panen || null,
      }));
    if (baru.length) {
      const { error } = await sb.from('wadah').insert(baru);
      if (error && /estimasi/i.test(error.message)) throw new Error('Kolom estimasi panen belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor), lalu simpan lagi.');
      if (error) throw new Error(error.message);
    }
    const idLama = (lama?.wadah || []).map(w => w.id);
    if (idLama.length) check(await sb.from('wadah').delete().in('id', idLama));

    if (fotoLamaDibuang && lama?.foto_url) await hapusFile(lama.foto_url);
    toast(id ? 'Lokasi diperbarui' : 'Lokasi ditambahkan');
    resetLokasi();
    await muatLokasi();
  });
});

// ================= PENGURUS =================
let pengurusCache = [];
function resetPengurus() {
  $('#f-pengurus').reset();
  $('#p-id').value = '';
  $('#p-preview').innerHTML = '';
  $('#pengurus-title').textContent = 'Tambah pengurus';
}
async function muatPengurus() {
  pengurusCache = check(await sb.from('pengurus').select('*').order('urutan').order('dibuat'));
  $('#l-pengurus').innerHTML = pengurusCache.length ? pengurusCache.map(p => `
    <div class="item">
      ${safeUrl(p.foto_url) ? `<img src="${esc(p.foto_url)}" alt="">` : '<span class="noimg"></span>'}
      <div class="meta"><b>${esc(p.nama)}</b><small>${esc(p.jabatan)} · urutan ${p.urutan}</small></div>
      <div class="acts">
        <button class="btn alt small" data-edit="${p.id}">Edit</button>
        <button class="btn danger small" data-del="${p.id}">Hapus</button>
      </div>
    </div>`).join('') : '<p class="empty">Belum ada pengurus.</p>';
}
$('#l-pengurus').addEventListener('click', async e => {
  const id = e.target.dataset.edit || e.target.dataset.del;
  const p = pengurusCache.find(x => x.id === id);
  if (!p) return;
  if (e.target.dataset.edit) {
    $('#p-id').value = p.id;
    $('#p-nama').value = p.nama;
    $('#p-jabatan').value = p.jabatan;
    $('#p-urutan').value = p.urutan;
    $('#p-foto').value = '';
    $('#p-preview').innerHTML = safeUrl(p.foto_url) ? `<img src="${esc(p.foto_url)}" alt="">` : '';
    $('#pengurus-title').textContent = 'Edit pengurus';
    $('#f-pengurus').scrollIntoView({ behavior: 'smooth' });
  } else if (confirm(`Hapus ${p.nama} dari susunan pengurus?`)) {
    await busy(e.target, async () => {
      check(await sb.from('pengurus').delete().eq('id', p.id));
      await hapusFile(p.foto_url);
      toast('Pengurus dihapus');
      await muatPengurus();
    });
  }
});
$('#p-reset').addEventListener('click', resetPengurus);
previewFile($('#p-foto'), $('#p-preview'));
$('#f-pengurus').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-pengurus button[type=submit]'), async () => {
    const id = $('#p-id').value;
    const lama = pengurusCache.find(x => x.id === id);
    const row = {
      nama: $('#p-nama').value.trim(),
      jabatan: $('#p-jabatan').value.trim(),
      urutan: parseInt($('#p-urutan').value, 10) || 0,
    };
    const [f] = await berkas($('#p-foto'));
    if (f) row.foto_url = await unggah(f, 'pengurus');
    if (id) check(await sb.from('pengurus').update(row).eq('id', id));
    else check(await sb.from('pengurus').insert(row));
    if (f && lama?.foto_url) await hapusFile(lama.foto_url);
    toast('Data pengurus disimpan');
    resetPengurus();
    await muatPengurus();
  });
});

// ================= DOKUMEN =================
const KELOMPOK_DOK = { legalitas: 'Legalitas & administrasi', keuangan: 'Laporan keuangan', lainnya: 'Dokumen lainnya' };
let dokumenCache = [];
let dokumenPunyaKelompok = true;

function resetDokumen() {
  $('#f-dokumen').reset();
  $('#d-id').value = '';
  $('#d-file-info').hidden = true;
  $('#dokumen-title').textContent = 'Unggah dokumen';
}

async function muatDokumen() {
  dokumenCache = check(await sb.from('dokumen').select('*').order('urutan').order('dibuat', { ascending: false }));
  const uji = await sb.from('dokumen').select('kategori').limit(1);
  dokumenPunyaKelompok = !uji.error;
  $('#d-err').textContent = dokumenPunyaKelompok ? '' :
    'Kolom kelompok/jenis dokumen belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor), lalu muat ulang halaman ini. Sementara itu dokumen tetap bisa diunggah tanpa kelompok.';
  const kelompok = d => d.kategori || 'keuangan';
  $('#l-dokumen').innerHTML = dokumenCache.length ? Object.entries(KELOMPOK_DOK).map(([k, nama]) => {
    const isi = dokumenCache.filter(d => kelompok(d) === k);
    if (!isi.length) return '';
    return `<div class="grup-unit">${esc(nama)}</div>` + isi.map(d => {
      const info = [d.jenis, d.nomor, d.tanggal_terbit ? tanggalID(d.tanggal_terbit) : '', `urutan ${d.urutan}`].filter(Boolean).join(' · ');
      return `<div class="item">
      <div class="meta"><b>${esc(d.judul)}</b><small>${esc(info)}</small></div>
      <div class="acts">
        <a class="btn alt small" href="${esc(safeUrl(d.file_url))}" target="_blank" rel="noopener">Lihat</a>
        <button class="btn alt small" data-edit="${d.id}">Edit</button>
        <button class="btn danger small" data-del="${d.id}">Hapus</button>
      </div>
    </div>`;
    }).join('');
  }).join('') : '<p class="empty">Belum ada dokumen.</p>';
}

$('#l-dokumen').addEventListener('click', async e => {
  const id = e.target.dataset.edit || e.target.dataset.del;
  const d = dokumenCache.find(x => x.id === id);
  if (!d) return;
  if (e.target.dataset.edit) {
    $('#d-id').value = d.id;
    $('#d-kategori').value = d.kategori || 'keuangan';
    $('#d-jenis').value = d.jenis || '';
    $('#d-tanggal').value = d.tanggal_terbit || '';
    $('#d-judul').value = d.judul;
    $('#d-nomor').value = d.nomor || '';
    $('#d-ket').value = d.keterangan || '';
    $('#d-urutan').value = d.urutan;
    $('#d-file').value = '';
    $('#d-file-info').textContent = 'File saat ini tetap dipakai. Pilih file baru hanya bila ingin menggantinya.';
    $('#d-file-info').hidden = false;
    $('#dokumen-title').textContent = 'Edit dokumen';
    $('#f-dokumen').scrollIntoView({ behavior: 'smooth' });
  } else if (confirm(`Hapus dokumen "${d.judul}"?`)) {
    await busy(e.target, async () => {
      check(await sb.from('dokumen').delete().eq('id', d.id));
      await hapusFile(d.file_url);
      toast('Dokumen dihapus');
      if ($('#d-id').value === d.id) resetDokumen();
      await muatDokumen();
    });
  }
});
$('#d-reset').addEventListener('click', resetDokumen);

$('#f-dokumen').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-dokumen button[type=submit]'), async () => {
    const id = $('#d-id').value;
    const lama = dokumenCache.find(x => x.id === id);
    const [f] = await berkas($('#d-file'));
    if (!id && !f) throw new Error('Pilih file dokumen (PDF atau foto/scan).');
    if (f && f.size > MAKS_MB * 1024 * 1024) throw new Error(`Ukuran file lebih dari ${MAKS_MB} MB.`);
    const row = {
      judul: $('#d-judul').value.trim(),
      keterangan: $('#d-ket').value.trim(),
      urutan: parseInt($('#d-urutan').value, 10) || 0,
    };
    if (dokumenPunyaKelompok) {
      row.kategori = $('#d-kategori').value;
      row.jenis = $('#d-jenis').value.trim();
      row.nomor = $('#d-nomor').value.trim();
      row.tanggal_terbit = $('#d-tanggal').value || null;
    }
    if (f) row.file_url = await unggah(f, 'dokumen', { image: false });
    if (id) check(await sb.from('dokumen').update(row).eq('id', id));
    else check(await sb.from('dokumen').insert(row));
    if (f && lama?.file_url) await hapusFile(lama.file_url);
    toast(id ? 'Dokumen diperbarui' : 'Dokumen diunggah');
    resetDokumen();
    await muatDokumen();
  });
});

// ================= UNIT USAHA =================
let unitCache = [];
const JENIS_WARNA = { berjalan: '#167a4c', rintisan: '#9a6200', rencana: '#0e5f8a' };
function resetUnit() {
  $('#f-unit').reset();
  $('#u-id').value = '';
  $('#u-preview').innerHTML = '';
  $('#u-hapusfoto-wrap').hidden = true;
  $('#unit-title').textContent = 'Tambah unit usaha';
}
function faktaKeTeks(f) {
  return (Array.isArray(f) ? f : []).map(x => x.label ? `${x.label}: ${x.nilai ?? ''}` : (x.nilai ?? '')).join('\n');
}
function teksKeFakta(t) {
  return t.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.indexOf(':');
    return i > 0 ? { label: l.slice(0, i).trim(), nilai: l.slice(i + 1).trim() } : { label: '', nilai: l };
  });
}
async function muatUnit() {
  unitCache = check(await sb.from('unit_usaha').select('*').order('urutan').order('dibuat'));
  $('#l-unit').innerHTML = unitCache.length ? unitCache.map(u => {
    const thumb = safeUrl(u.foto_url)
      ? `<img src="${esc(u.foto_url)}" alt="">`
      : `<span class="noimg" style="display:flex;align-items:center;justify-content:center;background:${(IKON[u.ikon] || IKON.umum).bg}">${(IKON[u.ikon] || IKON.umum).svg.replace('<svg ', '<svg width="28" height="28" ')}</span>`;
    return `<div class="item">${thumb}
      <div class="meta"><b>${esc(u.nama)}</b>
        <small><span class="status-dot" style="background:${JENIS_WARNA[u.status_jenis] || '#999'}"></span>${esc(u.status || '—')} · urutan ${u.urutan}</small>
        <span class="badge ${u.tampil ? 'on' : 'off'}">${u.tampil ? 'Tampil' : 'Disembunyikan'}</span></div>
      <div class="acts">
        <button class="btn alt small" data-edit="${u.id}">Edit</button>
        <button class="btn danger small" data-del="${u.id}">Hapus</button>
      </div></div>`;
  }).join('') : '<p class="empty">Belum ada unit usaha. Halaman memakai isi bawaan.</p>';
  isiPilihanUnit();
  gambarDaftarLokasi();
}
$('#l-unit').addEventListener('click', async e => {
  const id = e.target.dataset.edit || e.target.dataset.del;
  const u = unitCache.find(x => x.id === id);
  if (!u) return;
  if (e.target.dataset.edit) {
    $('#u-id').value = u.id;
    $('#u-nama').value = u.nama;
    $('#u-status').value = u.status || '';
    $('#u-jenis').value = u.status_jenis || 'berjalan';
    $('#u-ikon').value = u.ikon || 'umum';
    $('#u-urutan').value = u.urutan;
    $('#u-ringkasan').value = u.ringkasan || '';
    $('#u-deskripsi').value = u.deskripsi || '';
    $('#u-fakta').value = faktaKeTeks(u.fakta);
    $('#u-wa').value = u.wa_pesan || '';
    $('#u-istilah').value = u.istilah || '';
    $('#u-labelkom').value = u.label_komoditas || '';
    $('#u-tampil').checked = u.tampil;
    $('#u-foto').value = '';
    $('#u-hapusfoto').checked = false;
    $('#u-hapusfoto-wrap').hidden = !u.foto_url;
    $('#u-preview').innerHTML = safeUrl(u.foto_url) ? `<img src="${esc(u.foto_url)}" alt="">` : '';
    $('#unit-title').textContent = 'Edit unit usaha';
    $('#f-unit').scrollIntoView({ behavior: 'smooth' });
  } else if (confirm(`Hapus unit "${u.nama}"?`)) {
    await busy(e.target, async () => {
      check(await sb.from('unit_usaha').delete().eq('id', u.id));
      await hapusFile(u.foto_url);
      toast('Unit usaha dihapus');
      await muatUnit();
    });
  }
});
$('#u-reset').addEventListener('click', resetUnit);
previewFile($('#u-foto'), $('#u-preview'));
$('#f-unit').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-unit button[type=submit]'), async () => {
    const id = $('#u-id').value;
    const lama = unitCache.find(x => x.id === id);
    const row = {
      nama: $('#u-nama').value.trim(),
      status: $('#u-status').value.trim(),
      status_jenis: $('#u-jenis').value,
      ikon: $('#u-ikon').value,
      urutan: parseInt($('#u-urutan').value, 10) || 0,
      ringkasan: $('#u-ringkasan').value.trim(),
      deskripsi: $('#u-deskripsi').value.trim(),
      fakta: teksKeFakta($('#u-fakta').value),
      wa_pesan: $('#u-wa').value.trim(),
      tampil: $('#u-tampil').checked,
    };
    // Kolom sebutan hanya dikirim bila database sudah diperbarui (schema.sql terbaru)
    if (unitCache.some(u => 'istilah' in u)) {
      row.istilah = $('#u-istilah').value.trim() || 'Kolam';
      row.label_komoditas = $('#u-labelkom').value.trim() || 'Jenis ikan';
    }
    const [f] = await berkas($('#u-foto'));
    let fotoLamaDibuang = false;
    if (f) { row.foto_url = await unggah(f, 'unit'); fotoLamaDibuang = true; }
    else if ($('#u-hapusfoto').checked) { row.foto_url = null; fotoLamaDibuang = true; }
    if (id) check(await sb.from('unit_usaha').update(row).eq('id', id));
    else check(await sb.from('unit_usaha').insert(row));
    if (fotoLamaDibuang && lama?.foto_url) await hapusFile(lama.foto_url);
    toast(id ? 'Unit usaha diperbarui' : 'Unit usaha ditambahkan');
    resetUnit();
    await muatUnit();
  });
});

// ================= RINGKASAN KEUANGAN =================
let trans = { catatan: '', kolom: [], baris: [] };
function gambarTabel() {
  const k = trans.kolom;
  $('#tr-tabel').innerHTML = `<thead><tr><th>Uraian</th>${k.map((c, i) => `
      <th><div class="row"><input type="text" data-col="${i}" value="${esc(c)}"><button type="button" class="x" title="Hapus kolom" data-delcol="${i}">×</button></div></th>`).join('')}
      <th></th><th></th></tr></thead>
    <tbody>${trans.baris.map((b, r) => `<tr>
      <td><input type="text" data-r="${r}" data-f="uraian" value="${esc(b.uraian)}"></td>
      ${k.map((_, i) => `<td><input type="text" data-r="${r}" data-v="${i}" value="${esc((b.nilai || [])[i] ?? '')}"></td>`).join('')}
      <td><label class="tb"><input type="checkbox" data-r="${r}" data-f="tebal" ${b.tebal ? 'checked' : ''}> Tebal</label></td>
      <td><button type="button" class="x" title="Hapus baris" data-delrow="${r}">×</button></td>
    </tr>`).join('')}</tbody>`;
}
$('#tr-tabel').addEventListener('input', e => {
  const el = e.target, d = el.dataset;
  if (d.col !== undefined) trans.kolom[+d.col] = el.value;
  else if (d.r !== undefined) {
    const b = trans.baris[+d.r];
    if (d.f === 'uraian') b.uraian = el.value;
    else if (d.f === 'tebal') b.tebal = el.checked;
    else if (d.v !== undefined) { b.nilai = b.nilai || []; b.nilai[+d.v] = el.value; }
  }
});
$('#tr-tabel').addEventListener('change', e => {
  if (e.target.dataset.f === 'tebal') trans.baris[+e.target.dataset.r].tebal = e.target.checked;
});
$('#tr-tabel').addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.delrow !== undefined) { trans.baris.splice(+d.delrow, 1); gambarTabel(); }
  if (d.delcol !== undefined && confirm(`Hapus kolom "${trans.kolom[+d.delcol]}"?`)) {
    trans.kolom.splice(+d.delcol, 1);
    trans.baris.forEach(b => (b.nilai || []).splice(+d.delcol, 1));
    gambarTabel();
  }
});
$('#tr-addrow').addEventListener('click', () => {
  trans.baris.push({ uraian: '', nilai: trans.kolom.map(() => ''), tebal: false });
  gambarTabel();
});
$('#tr-addcol').addEventListener('click', () => {
  const last = trans.kolom[trans.kolom.length - 1] || '';
  const m = last.match(/(\d{4})/);
  trans.kolom.push(m ? last.replace(m[1], String(+m[1] + 1)) : `Tahun ${new Date().getFullYear()}`);
  trans.baris.forEach(b => { b.nilai = b.nilai || []; b.nilai.push(''); });
  gambarTabel();
});
async function muatTrans() {
  const row = check(await sb.from('pengaturan').select('nilai').eq('kunci', 'transparansi').maybeSingle());
  const t = row?.nilai || {};
  trans = {
    catatan: t.catatan || '',
    kolom: Array.isArray(t.kolom) ? t.kolom : ['Tahun 2025', 'Tahun 2026'],
    baris: Array.isArray(t.baris) ? t.baris : [],
  };
  $('#tr-catatan').value = trans.catatan;
  gambarTabel();
}
$('#f-trans').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-trans button[type=submit]'), async () => {
    trans.catatan = $('#tr-catatan').value.trim();
    trans.baris = trans.baris.filter(b => (b.uraian || '').trim() || (b.nilai || []).some(v => String(v || '').trim()));
    trans.baris.forEach(b => { b.nilai = trans.kolom.map((_, i) => (b.nilai || [])[i] ?? ''); });
    check(await sb.from('pengaturan').upsert([{ kunci: 'transparansi', nilai: trans, diperbarui: new Date().toISOString() }]));
    gambarTabel();
    toast('Ringkasan keuangan disimpan');
  });
});

// ================= MEDIA SOSIAL =================
const SOSMED_BAWAAN = [{ platform: 'instagram', url: 'https://www.instagram.com/bahtera.nusantara/' }];
let sosmedBaris = [];   // [{ platform, isian }]

function cekSosmed(b) {
  const url = linkSosmed(b.platform, b.isian);
  return { url, pesan: !String(b.isian || '').trim() ? 'Kosong: baris ini tidak disimpan.'
    : url ? `Membuka: ${url}` : 'Belum valid. Tempel link lengkap (https://…) atau nama akun.' };
}
function gambarSosmed() {
  const opsi = sel => Object.entries(SOSMED).map(([k, p]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(p.nama)}</option>`).join('');
  $('#s-sosmed').innerHTML = sosmedBaris.length ? sosmedBaris.map((b, i) => {
    const c = cekSosmed(b);
    return `<div class="sosmed-baris">
      <select data-i="${i}" data-f="platform" aria-label="Platform akun ${i + 1}">${opsi(b.platform)}</select>
      <input type="text" data-i="${i}" data-f="isian" value="${esc(b.isian)}" placeholder="https://… atau @namaakun" aria-label="Link atau nama akun ${i + 1}">
      <div class="sb-acts">
        <button type="button" data-aksi="naik" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Pindah ke atas">↑</button>
        <button type="button" class="hapus" data-aksi="hapus" data-i="${i}" aria-label="Hapus akun ${i + 1}">×</button>
      </div>
      <span class="sb-cek ${c.url || !String(b.isian || '').trim() ? '' : 'salah'}" data-cek="${i}">${esc(c.pesan)}</span>
    </div>`;
  }).join('') : '<p class="empty">Belum ada akun media sosial.</p>';
}
$('#s-sosmed').addEventListener('input', e => {
  const { i, f } = e.target.dataset;
  if (i === undefined) return;
  sosmedBaris[+i][f] = e.target.value;
  if (f === 'isian' && /^https?:\/\//i.test(e.target.value.trim())) {
    // Link ditempel: sesuaikan pilihan platform otomatis
    const tebak = platformDari(e.target.value.trim());
    if (tebak !== 'lainnya' && tebak !== sosmedBaris[+i].platform) {
      sosmedBaris[+i].platform = tebak;
      e.target.closest('.sosmed-baris').querySelector('select').value = tebak;
    }
  }
  const c = cekSosmed(sosmedBaris[+i]);
  const cek = $(`#s-sosmed [data-cek="${i}"]`);
  cek.textContent = c.pesan;
  cek.classList.toggle('salah', !c.url && !!String(sosmedBaris[+i].isian || '').trim());
});
$('#s-sosmed').addEventListener('click', e => {
  const t = e.target.closest('button[data-aksi]');
  if (!t) return;
  const i = +t.dataset.i;
  if (t.dataset.aksi === 'naik' && i > 0) [sosmedBaris[i - 1], sosmedBaris[i]] = [sosmedBaris[i], sosmedBaris[i - 1]];
  if (t.dataset.aksi === 'hapus') sosmedBaris.splice(i, 1);
  gambarSosmed();
});
$('#s-sosmed-tambah').addEventListener('click', () => {
  sosmedBaris.push({ platform: 'instagram', isian: '' });
  gambarSosmed();
  $(`#s-sosmed input[data-i="${sosmedBaris.length - 1}"]`)?.focus();
});
function sosmedUntukDisimpan() {
  const hasil = [];
  sosmedBaris.forEach((b, i) => {
    if (!String(b.isian || '').trim()) return;
    const { url } = cekSosmed(b);
    if (!url) throw new Error(`Akun media sosial ke-${i + 1} belum valid. Tempel link lengkap (https://…) atau nama akun.`);
    hasil.push({ platform: b.platform, url });
  });
  return hasil;
}

// ================= PENGATURAN =================
async function muatPengaturan() {
  const rows = check(await sb.from('pengaturan').select('kunci,nilai'));
  const cfg = Object.fromEntries(rows.map(r => [r.kunci, r.nilai || {}]));
  const k = cfg.kontak || {}, p = cfg.profil || {};
  $('#s-wa').value = k.wa ? waLocal(k.wa).replace(/-/g, '') : '';
  $('#s-email').value = k.email || '';
  $('#s-alamat').value = k.alamat || '';
  $('#s-jam').value = k.jam || '';
  $('#s-maps').value = k.maps_embed || '';
  sosmedBaris = (Array.isArray(k.sosmed) ? k.sosmed : SOSMED_BAWAAN)
    .map(a => ({ platform: SOSMED[a.platform] ? a.platform : platformDari(a.url), isian: a.url || '' }));
  gambarSosmed();
  $('#s-sejarah').value = p.sejarah || '';
  $('#s-visi').value = p.visi || '';
  $('#s-misi').value = Array.isArray(p.misi) ? p.misi.join('\n') : '';
  $('#s-npwp').value = p.npwp || '';
  $('#s-nib').value = p.nib || '';
}
$('#f-pengaturan').addEventListener('submit', e => {
  e.preventDefault();
  busy(e.submitter || $('#f-pengaturan button[type=submit]'), async () => {
    const now = new Date().toISOString();
    const sosmed = sosmedUntukDisimpan();
    check(await sb.from('pengaturan').upsert([
      { kunci: 'kontak', diperbarui: now, nilai: {
        wa: $('#s-wa').value.trim(), email: $('#s-email').value.trim(),
        alamat: $('#s-alamat').value.trim(), jam: $('#s-jam').value.trim(),
        maps_embed: $('#s-maps').value.trim(), sosmed } },
      { kunci: 'profil', diperbarui: now, nilai: {
        sejarah: $('#s-sejarah').value.trim(), visi: $('#s-visi').value.trim(),
        misi: $('#s-misi').value.split('\n').map(s => s.trim()).filter(Boolean),
        npwp: $('#s-npwp').value.trim(), nib: $('#s-nib').value.trim() } },
    ]));
    toast('Kontak & profil disimpan');
  });
});

// ================= SURAT =================
const surat = pasangSurat({ getSb: () => sb, toast, busy });

// ================= AKUN ADMIN =================
let akunCache = [];
let emailSaya = '';
const URL_ADMIN = 'https://bahteranusantara.web.id/admin/';

// Password acak mudah dibaca (tanpa huruf/angka yang mirip seperti l, 1, O, 0)
function passwordAcak() {
  const huruf = 'abcdefghjkmnpqrstuvwxyz', angka = '23456789';
  const ambil = (set, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => set[x % set.length]).join('');
  return `${ambil(huruf, 4)}-${ambil(angka, 4)}-${ambil(huruf, 4)}`;
}

function pesanAkun(e) {
  const m = e?.message || String(e);
  if (/function .*admin_(tambah|hapus|atur_password)|could not find the function|schema cache/i.test(m))
    return 'Fitur ini perlu tabel & fungsi baru. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor → Run).';
  return m;
}

async function muatAkun() {
  const el = $('#l-akun');
  $('#ak-err').textContent = '';
  const { data, error } = await sb.from('admin').select('*').order('dibuat', { ascending: true, nullsFirst: true }).order('email');
  if (error) {
    // Kolom baru belum ada atau tabel belum bisa dibaca: tampilkan petunjuk menjalankan schema.sql
    el.innerHTML = '';
    $('#ak-err').textContent = 'Daftar admin belum bisa dimuat. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor → Run), lalu muat ulang halaman ini.';
    return;
  }
  akunCache = data || [];
  el.innerHTML = akunCache.length ? akunCache.map(a => {
    const saya = a.email.toLowerCase() === emailSaya;
    const inisial = (a.nama || a.email).trim().charAt(0).toUpperCase();
    return `<div class="item">
      <span class="ak-avatar" aria-hidden="true">${esc(inisial)}</span>
      <div class="meta"><b>${esc(a.nama || a.email)}${saya ? '<span class="ak-anda">Anda</span>' : ''}</b>
        <small>${a.jabatan ? esc(a.jabatan) + ' · ' : ''}${esc(a.email)}</small></div>
      ${saya ? '' : `<div class="acts">
        <button class="btn alt small" data-pw="${esc(a.email)}">Atur password</button>
        <button class="btn danger small" data-cabut="${esc(a.email)}">Cabut akses</button>
      </div>`}
    </div>`;
  }).join('') : '<p class="empty">Belum ada admin.</p>';
}

function infoLogin(email, password) {
  const teks = [`Akun admin website BUM Desa Bahtera Nusantara`, `Alamat: ${URL_ADMIN}`, `Email: ${email}`,
    password ? `Password sementara: ${password}` : 'Password: (pakai password akun Anda yang sudah ada)',
    password ? 'Setelah login, segera ganti password di menu 🔑 Akun Admin → Ganti password saya.' : ''].filter(Boolean).join('\n');
  $('#ak-teks').textContent = teks;
  $('#ak-wa').href = 'https://wa.me/?text=' + encodeURIComponent(teks);
  $('#ak-info').hidden = false;
}

$('#ak-buat').addEventListener('click', () => { $('#ak-pass').value = passwordAcak(); });

$('#f-akun').addEventListener('submit', e => {
  e.preventDefault();
  const btn = e.submitter || $('#f-akun button[type=submit]');
  busy(btn, async () => {
    const email = $('#ak-email').value.trim().toLowerCase();
    if (!$('#ak-pass').value) $('#ak-pass').value = passwordAcak();
    const password = $('#ak-pass').value;
    if (password.length < 8) throw new Error('Password sementara minimal 8 karakter.');
    const { data, error } = await sb.rpc('admin_tambah', {
      p_email: email, p_nama: $('#ak-nama').value.trim(), p_jabatan: $('#ak-jabatan').value.trim(), p_password: password,
    });
    if (error) throw new Error(pesanAkun(error));
    infoLogin(email, data?.akun_baru ? password : '');
    toast(data?.akun_baru ? 'Admin baru ditambahkan' : 'Email ini sudah punya akun; kini dijadikan admin');
    ['#ak-nama', '#ak-jabatan', '#ak-email', '#ak-pass'].forEach(s => { $(s).value = ''; });
    await muatAkun();
  });
});

$('#l-akun').addEventListener('click', async e => {
  const t = e.target.closest('button[data-pw], button[data-cabut]');
  if (!t) return;
  const email = t.dataset.pw || t.dataset.cabut;
  const a = akunCache.find(x => x.email === email);
  const nama = a?.nama || email;
  if (t.dataset.pw) {
    const usul = passwordAcak();
    const pw = window.prompt(`Password baru untuk ${nama} (minimal 8 karakter):`, usul);
    if (pw === null) return;
    await busy(t, async () => {
      if (pw.trim().length < 8) throw new Error('Password minimal 8 karakter.');
      const { error } = await sb.rpc('admin_atur_password', { p_email: email, p_password: pw.trim() });
      if (error) throw new Error(pesanAkun(error));
      infoLogin(email, pw.trim());
      toast('Password diperbarui');
    });
    return;
  }
  if (!confirm(`Cabut akses admin ${nama} (${email})?\n\nAkun login-nya akan dihapus dan ia tidak bisa masuk lagi.`)) return;
  await busy(t, async () => {
    const { error } = await sb.rpc('admin_hapus', { p_email: email, p_hapus_akun: true });
    if (error) throw new Error(pesanAkun(error));
    toast('Akses admin dicabut');
    await muatAkun();
  });
});

$('#ak-salin').addEventListener('click', async () => {
  const teks = $('#ak-teks').textContent;
  try { await navigator.clipboard.writeText(teks); toast('Info login disalin'); }
  catch { window.prompt('Salin info login ini:', teks); }
});

$('#f-pwsaya').addEventListener('submit', e => {
  e.preventDefault();
  const btn = e.submitter || $('#f-pwsaya button[type=submit]');
  busy(btn, async () => {
    const p1 = $('#pw-1').value, p2 = $('#pw-2').value;
    if (p1.length < 8) throw new Error('Password minimal 8 karakter.');
    if (p1 !== p2) throw new Error('Kedua password tidak sama.');
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) throw new Error(pesanError(error));
    $('#pw-1').value = ''; $('#pw-2').value = '';
    toast('Password Anda sudah diganti');
  });
});

// ================= LOGIN =================
async function masukDasbor(session) {
  $('#who-email').textContent = session.user.email;
  emailSaya = String(session.user.email || '').toLowerCase();
  $('#pw-who').textContent = `Akun: ${session.user.email}`;
  $('#btn-logout').hidden = false;
  const ok = check(await sb.rpc('is_admin'));
  if (!ok) { show('denied'); return; }
  show('app');
  resetBerita();
  await Promise.all([muatBerita(), muatGaleri(), muatUnit().then(muatLokasi), muatPengurus(), muatDokumen(), muatTrans(), muatPengaturan(), surat.muat(), muatAkun()])
    .catch(e => toast('Gagal memuat data: ' + e.message, true));
}

$('#f-login').addEventListener('submit', async e => {
  e.preventDefault();
  $('#l-err').textContent = '';
  const btn = $('#f-login button');
  btn.disabled = true;
  const { data, error } = await sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-pass').value });
  btn.disabled = false;
  if (error) { $('#l-err').textContent = error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message; return; }
  await masukDasbor(data.session);
});

$('#btn-logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  location.reload();
});

// ================= LUPA PASSWORD =================
const PESAN_ERROR = {
  'over_email_send_rate_limit': 'Batas kirim email tercapai. Coba lagi sekitar 1 jam lagi.',
  'email_address_not_authorized': 'Email ini belum bisa menerima email dari Supabase. Lihat panduan di README (SMTP).',
  'otp_expired': 'Tautan reset sudah kedaluwarsa atau sudah pernah dipakai. Minta tautan baru.',
};
function pesanError(err) {
  const code = err?.code || '';
  if (PESAN_ERROR[code]) return PESAN_ERROR[code];
  if (/rate limit/i.test(err?.message || '')) return PESAN_ERROR.over_email_send_rate_limit;
  if (/not authorized/i.test(err?.message || '')) return PESAN_ERROR.email_address_not_authorized;
  return err?.message || String(err);
}

$('#to-forgot').addEventListener('click', e => {
  e.preventDefault();
  $('#fg-email').value = $('#l-email').value;
  $('#fg-err').textContent = ''; $('#fg-ok').textContent = '';
  show('forgot');
});
$('#to-login').addEventListener('click', e => { e.preventDefault(); show('login'); });

$('#f-forgot').addEventListener('submit', async e => {
  e.preventDefault();
  $('#fg-err').textContent = ''; $('#fg-ok').textContent = '';
  const btn = $('#f-forgot button');
  btn.disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail($('#fg-email').value.trim(), {
    redirectTo: location.origin + location.pathname,
  });
  btn.disabled = false;
  if (error) { $('#fg-err').textContent = pesanError(error); return; }
  $('#fg-ok').textContent = 'Jika email terdaftar, tautan reset sudah dikirim. Cek kotak masuk dan folder spam.';
});

$('#f-reset').addEventListener('submit', async e => {
  e.preventDefault();
  $('#rs-err').textContent = '';
  const p1 = $('#rs-pass').value, p2 = $('#rs-pass2').value;
  if (p1.length < 8) { $('#rs-err').textContent = 'Password minimal 8 karakter.'; return; }
  if (p1 !== p2) { $('#rs-err').textContent = 'Kedua password tidak sama.'; return; }
  const btn = $('#f-reset button');
  btn.disabled = true;
  const { error } = await sb.auth.updateUser({ password: p1 });
  btn.disabled = false;
  if (error) { $('#rs-err').textContent = pesanError(error); return; }
  toast('Password baru tersimpan');
  const { data } = await sb.auth.getSession();
  if (data.session) await masukDasbor(data.session); else show('login');
});

function tampilkanReset(session) {
  $('#rs-who').textContent = session?.user?.email ? `Akun: ${session.user.email}` : '';
  show('reset');
}

(async () => {
  if (!isConfigured()) { show('noconfig'); return; }

  // Baca tanda dari tautan email SEBELUM Supabase membersihkan alamat
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  let modeReset = hash.get('type') === 'recovery' || query.get('type') === 'recovery';
  const errDesc = hash.get('error_description') || query.get('error_description');
  const errCode = hash.get('error_code') || query.get('error_code');

  try { sb = await getClient(); }
  catch (e) { show('noconfig'); $('#v-noconfig p').textContent = 'Gagal memuat Supabase: ' + e.message; return; }

  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { modeReset = true; tampilkanReset(session); }
  });

  const { data } = await sb.auth.getSession();
  if (location.hash || query.has('code')) history.replaceState(null, '', location.pathname);

  if (errDesc) {
    show('login');
    $('#l-err').textContent = PESAN_ERROR[errCode] || decodeURIComponent(errDesc.replace(/\+/g, ' '));
    return;
  }
  if (modeReset && data.session) { tampilkanReset(data.session); return; }
  if (data.session) await masukDasbor(data.session);
  else show('login');
})();
