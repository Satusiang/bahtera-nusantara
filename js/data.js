// Mengisi halaman publik dengan data dari Supabase.
// Jika Supabase belum dikonfigurasi atau gagal dihubungi, isi statis di HTML tetap tampil.
import { getClient, esc, safeUrl, tanggalID, waIntl, waLocal, mapsInfo, ringkas, STATUS_KELAS, slug, SOSMED, platformDari, labelSosmed } from './sb.js';

const WA_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z"/></svg>';
const nomor = i => String(i + 1).padStart(2, '0');

const $ = (sel) => document.querySelector(sel);

function setText(key, value) {
  if (value == null || String(value).trim() === '') return; // biarkan isi bawaan
  document.querySelectorAll(`[data-bind="${key}"]`).forEach(el => { el.textContent = value; });
}

// ---------- format berita (gaya portal) ----------
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const hariTanggal = iso => {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${tanggalID(iso)}`;
};
const jamWIB = j => j ? `${String(j).slice(0, 5).replace(':', '.')} WIB` : '';
const leadBerita = (b, n = 180) => b.ringkasan || ringkas(b.isi, n);
const fotoBerita = b => {
  const foto = safeUrl(b.foto_url);
  return foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : '<img class="logo-ganti" src="assets/logo.png" alt="" loading="lazy">';
};
const rubrikLabel = b => b.kategori ? `<span class="rubrik">${esc(b.kategori)}</span>` : '';
const urlBerita = id => `berita.html?id=${encodeURIComponent(id)}`;

// Kartu berita (Beranda & Kegiatan)
function kartuBerita(b) {
  const foto = safeUrl(b.foto_url);
  return `<article><a class="card-link" href="${urlBerita(b.id)}">
    <div class="img${foto ? '' : ' kosong'}">${fotoBerita(b)}</div>
    <div class="txt">${rubrikLabel(b)}<time>${esc(tanggalID(b.tanggal))}</time><h3>${esc(b.judul)}</h3><p>${esc(leadBerita(b, 140))}</p></div>
  </a></article>`;
}

// Baris berita (daftar Terbaru & Baca juga): foto kecil di kiri
function barisBerita(b) {
  const foto = safeUrl(b.foto_url);
  const nFoto = (safeUrl(b.foto_url) ? 1 : 0) + (Array.isArray(b.foto_lain) ? b.foto_lain.length : 0);
  const meta = [hariTanggal(b.tanggal), jamWIB(b.jam), b.penulis, nFoto > 1 ? `${nFoto} foto` : ''].filter(Boolean).join(' · ');
  return `<article class="news-row"><a href="${urlBerita(b.id)}">
    <div class="nr-foto${foto ? '' : ' kosong'}">${fotoBerita(b)}</div>
    <div class="nr-txt">${rubrikLabel(b)}<h3>${esc(b.judul)}</h3><p>${esc(leadBerita(b, 160))}</p><span class="nr-meta">${esc(meta)}</span></div>
  </a></article>`;
}

// Alamat untuk pencarian peta: buang RT/RW (membingungkan Google) dan lengkapi wilayah
function alamatUntukPeta(alamat) {
  let a = String(alamat).replace(/\bRT\.?\s*\d+\s*\/?\s*(RW\.?\s*\d+)?/gi, ' ').replace(/\bRW\.?\s*\d+/gi, ' ');
  a = a.replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim().replace(/^,|,$/g, '');
  if (!/bekasi/i.test(a)) a += ', Kabupaten Bekasi';
  if (!/jawa barat/i.test(a)) a += ', Jawa Barat';
  return a;
}

// Akun media sosial dari pengaturan admin; tanpa data, isi bawaan di HTML tetap tampil
function tampilSosmed(daftar) {
  const akun = daftar.map(a => ({ url: safeUrl(a?.url), platform: SOSMED[a?.platform] ? a.platform : platformDari(a?.url) }))
    .filter(a => a.url);
  document.querySelectorAll('[data-sosmed]').forEach(el => {
    const lengkap = el.dataset.sosmed === 'lengkap';
    el.innerHTML = akun.map(a => {
      const p = SOSMED[a.platform] || SOSMED.lainnya;
      const label = labelSosmed(a.url);
      const teks = lengkap ? `${p.nama} · ${label}` : (label || p.nama);
      return `<a class="sosmed-link" href="${esc(a.url)}" target="_blank" rel="noopener me" aria-label="${esc(`${p.nama} ${label}`)} (buka di tab baru)">${p.svg}<span>${esc(teks)}</span></a>`;
    }).join('');
    const blok = el.closest('[data-sosmed-blok]');
    if (blok) blok.hidden = !akun.length;
  });
}

async function muatPengaturan(sb) {
  const { data, error } = await sb.from('pengaturan').select('kunci,nilai');
  if (error || !data) return;
  const cfg = Object.fromEntries(data.map(r => [r.kunci, r.nilai || {}]));
  const k = cfg.kontak || {};
  const p = cfg.profil || {};

  if (k.wa) {
    window.WA_NUMBER = waIntl(k.wa);
    document.querySelectorAll('[data-bind="wa"]').forEach(a => {
      a.textContent = waLocal(k.wa);
      a.href = `https://wa.me/${window.WA_NUMBER}`;
    });
  }
  if (k.email) {
    document.querySelectorAll('[data-bind="email"]').forEach(a => {
      a.textContent = k.email;
      a.href = `mailto:${k.email}`;
    });
  }
  // Lengkapi kabupaten bila admin belum menuliskannya
  if (k.alamat && !/bekasi/i.test(k.alamat)) setText('alamat', `${k.alamat.trim().replace(/,$/, '')}, Kab. Bekasi`);
  else setText('alamat', k.alamat);
  setText('jam', k.jam);
  if (Array.isArray(k.sosmed)) tampilSosmed(k.sosmed);
  const peta = $('#peta');
  const mp = mapsInfo(k.maps_embed);
  // Link pendek (maps.app.goo.gl) atau isian kosong tidak bisa disematkan:
  // tampilkan peta berdasarkan alamat kantor; tombol tetap memakai link dari admin.
  if (!mp.embed && k.alamat) {
    const dariAlamat = mapsInfo(alamatUntukPeta(k.alamat));
    mp.embed = dariAlamat.embed;
    mp.link = mp.link || dariAlamat.link;
  }
  if (peta && (mp.embed || mp.link)) {
    peta.hidden = false;
    const tombol = mp.link ? `<a class="btn map-btn" href="${esc(mp.link)}" target="_blank" rel="noopener">Buka di Google Maps</a>` : '';
    if (mp.embed) {
      peta.innerHTML = `<iframe src="${esc(mp.embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Peta lokasi BUM Desa" allowfullscreen></iframe>${tombol}`;
      peta.classList.add('has-map');
    } else {
      peta.innerHTML = `<b style="color:var(--navy)">Lokasi kantor BUM Desa</b>${tombol}`;
    }
  }

  setText('sejarah', p.sejarah);
  setText('visi', p.visi);
  setText('npwp', p.npwp);
  setText('nib', p.nib);
  const misi = $('#misi');
  if (misi && Array.isArray(p.misi) && p.misi.filter(Boolean).length) {
    misi.innerHTML = p.misi.filter(Boolean).map(m => `<li>${esc(m)}</li>`).join('');
  }
}

async function muatPengurus(sb) {
  const el = $('#pengurus');
  if (!el) return;
  const { data, error } = await sb.from('pengurus').select('*').order('urutan').order('dibuat');
  if (error || !data || !data.length) return;
  el.innerHTML = data.map(o => {
    const foto = safeUrl(o.foto_url);
    const av = foto ? `<img src="${esc(foto)}" alt="${esc(o.nama)}" loading="lazy">` : esc((o.nama || '?').trim().charAt(0).toUpperCase());
    return `<div class="person"><div class="avatar">${av}</div><b>${esc(o.nama)}</b><small>${esc(o.jabatan)}</small></div>`;
  }).join('');
}

// Berita terbaru (Beranda & Kegiatan): 3 kabar terakhir
async function muatBerita(sb) {
  const terbaru = $('#berita-terbaru');
  if (!terbaru) return;
  const { data, error } = await sb.from('berita').select('*').eq('terbit', true)
    .order('tanggal', { ascending: false }).order('dibuat', { ascending: false }).limit(3);
  if (error || !data || !data.length) return;
  terbaru.innerHTML = data.map(kartuBerita).join('');
  const sec = $('#kabar');
  if (sec) sec.hidden = false;
}

// ---------- halaman Berita: daftar (berita.html), rubrik (?kategori=), tag (?tag=), baca (?id=) ----------
const BERITA_PER_MUAT = 12;
const BERITA_HEADLINE = 4; // 1 berita utama + 3 di sampingnya

function blokHeadline(list) {
  const [u, ...samping] = list;
  const foto = safeUrl(u.foto_url);
  return `<div class="headline">
    <a class="hl-utama" href="${urlBerita(u.id)}">
      <div class="hl-foto${foto ? '' : ' kosong'}">${fotoBerita(u)}</div>
      <div class="hl-txt">${rubrikLabel(u)}<h2>${esc(u.judul)}</h2><p>${esc(leadBerita(u, 240))}</p>
        <span class="nr-meta">${esc([hariTanggal(u.tanggal), jamWIB(u.jam)].filter(Boolean).join(' · '))}</span></div>
    </a>
    ${samping.length ? `<div class="hl-samping">${samping.map(b => `
      <a class="hl-kecil" href="${urlBerita(b.id)}">
        <div class="hk-foto${safeUrl(b.foto_url) ? '' : ' kosong'}">${fotoBerita(b)}</div>
        <div>${rubrikLabel(b)}<h3>${esc(b.judul)}</h3><span class="nr-meta">${esc(tanggalID(b.tanggal))}</span></div>
      </a>`).join('')}</div>` : ''}
  </div>`;
}

async function tabRubrik(sb, aktif) {
  const nav = $('#rubrik-tabs');
  const { data, error } = await sb.from('berita').select('kategori').eq('terbit', true);
  if (error || !data) return;
  const daftar = [...new Set(data.map(x => (x.kategori || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  if (!daftar.length) return;
  nav.innerHTML = [`<a href="berita.html"${aktif ? '' : ' aria-current="page"'}>Semua</a>`]
    .concat(daftar.map(k => `<a href="berita.html?kategori=${encodeURIComponent(k)}"${k === aktif ? ' aria-current="page"' : ''}>${esc(k)}</a>`)).join('');
  nav.hidden = false;
}

async function muatHalamanBerita(sb) {
  if (!$('#berita-daftar')) return;
  const qs = new URLSearchParams(location.search);
  const id = qs.get('id');
  if (id) { await bacaBerita(sb, id); return; }
  const rubrik = (qs.get('kategori') || '').trim();
  const tag = (qs.get('tag') || '').trim();
  const tersaring = Boolean(rubrik || tag);

  if (tersaring) {
    const judul = rubrik ? rubrik : `#${tag}`;
    $('#berita-h1').textContent = judul;
    $('#berita-lead').textContent = rubrik ? `Berita dalam rubrik ${rubrik}.` : `Berita dengan tag ${tag}.`;
    $('#berita-crumb').innerHTML = `<a href="berita.html">Berita</a> / ${esc(judul)}`;
    document.title = `${judul} – Berita BUM Desa Bahtera Nusantara`;
  }
  tabRubrik(sb, rubrik);

  const utama = $('#berita-utama'), semua = $('#berita-semua'), lagi = $('#berita-lagi'), judulList = $('#berita-semua-judul');
  let dari = 0;
  const ambil = async (n) => {
    let q = sb.from('berita').select('*', { count: 'exact' }).eq('terbit', true);
    if (rubrik) q = q.eq('kategori', rubrik);
    if (tag) q = q.contains('tag', [tag]);
    const { data, error, count } = await q.order('tanggal', { ascending: false }).order('jam', { ascending: false, nullsFirst: false })
      .order('dibuat', { ascending: false }).range(dari, dari + n - 1);
    if (error) throw error;
    return { data: data || [], count: count ?? 0 };
  };
  let hasil;
  try { hasil = await ambil(tersaring ? BERITA_PER_MUAT : BERITA_HEADLINE + BERITA_PER_MUAT); }
  catch {
    if (tersaring) { semua.innerHTML = '<p class="empty">Berita belum dapat dimuat. Silakan muat ulang halaman.</p>'; return; }
    // Kolom baru belum ada (schema belum dijalankan): coba tanpa urutan jam
    try {
      const r = await sb.from('berita').select('*', { count: 'exact' }).eq('terbit', true)
        .order('tanggal', { ascending: false }).order('dibuat', { ascending: false }).range(0, BERITA_HEADLINE + BERITA_PER_MUAT - 1);
      if (r.error) throw r.error;
      hasil = { data: r.data || [], count: r.count ?? 0 };
    } catch { semua.innerHTML = '<p class="empty">Berita belum dapat dimuat. Silakan muat ulang halaman.</p>'; return; }
  }
  if (!hasil.data.length) {
    semua.innerHTML = `<p class="empty">${tersaring ? 'Belum ada berita di sini.' : 'Belum ada berita. Kabar perkembangan BUM Desa akan tampil di sini.'}</p>`;
    return;
  }
  let sisa = hasil.data;
  if (!tersaring) {
    utama.innerHTML = blokHeadline(hasil.data.slice(0, BERITA_HEADLINE));
    sisa = hasil.data.slice(BERITA_HEADLINE);
  }
  semua.innerHTML = sisa.map(barisBerita).join('');
  judulList.hidden = !sisa.length;
  dari = hasil.data.length;
  lagi.hidden = dari >= hasil.count;
  lagi.addEventListener('click', async () => {
    lagi.disabled = true; lagi.textContent = 'Memuat…';
    try {
      const r = await ambil(BERITA_PER_MUAT);
      semua.insertAdjacentHTML('beforeend', r.data.map(barisBerita).join(''));
      judulList.hidden = false;
      dari += r.data.length;
      lagi.hidden = !r.data.length || dari >= r.count;
    } catch { /* tombol tetap ada untuk dicoba lagi */ }
    lagi.disabled = false; lagi.textContent = 'Muat berita lainnya';
  });
}

const IKON_BAGI = {
  wa: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z"/></svg>',
  fb: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8z"/></svg>',
  x: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M17.7 3H21l-7.2 8.2L22 21h-6.6l-5.2-6.4L4.3 21H1l7.7-8.8L1 3h6.8l4.7 5.8L17.7 3zm-1.2 16h1.8L7.6 4.9H5.7L16.5 19z"/></svg>',
  salin: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};

function bagiBerita(judul, tautan) {
  const t = encodeURIComponent(tautan), j = encodeURIComponent(judul);
  return `<div class="bagi" aria-label="Bagikan berita">
    <span class="bagi-label">Bagikan:</span>
    <a class="bagi-wa" href="https://wa.me/?text=${encodeURIComponent(`${judul}\n${tautan}`)}" target="_blank" rel="noopener" aria-label="Bagikan ke WhatsApp">${IKON_BAGI.wa}<span>WhatsApp</span></a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${t}" target="_blank" rel="noopener" aria-label="Bagikan ke Facebook">${IKON_BAGI.fb}<span>Facebook</span></a>
    <a href="https://twitter.com/intent/tweet?text=${j}&url=${t}" target="_blank" rel="noopener" aria-label="Bagikan ke X">${IKON_BAGI.x}<span>X</span></a>
    <button type="button" class="bagi-salin" data-url="${esc(tautan)}" aria-label="Salin tautan berita">${IKON_BAGI.salin}<span>Salin tautan</span></button>
  </div>`;
}

// Penampil foto layar penuh: tombol ‹ ›, panah keyboard, Esc, dan usap di HP
function bukaPenampil(fotos, mulai = 0, kredit = '') {
  if (!fotos.length) return;
  let i = mulai;
  let lb = document.getElementById('penampil');
  if (!lb) {
    lb = document.createElement('div');
    lb.id = 'penampil';
    lb.className = 'penampil';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Penampil foto');
    lb.innerHTML = `<button type="button" class="pn-tutup" aria-label="Tutup">×</button>
      <button type="button" class="pn-geser pn-kiri" aria-label="Foto sebelumnya">‹</button>
      <figure><img alt=""><figcaption><span class="pn-ket"></span><span class="pn-no"></span></figcaption></figure>
      <button type="button" class="pn-geser pn-kanan" aria-label="Foto berikutnya">›</button>`;
    document.body.appendChild(lb);
    // Pendengar dipasang sekali; aksinya mengikuti foto yang sedang dibuka (lb._geser / lb._tutup)
    lb.addEventListener('click', e => {
      if (e.target.closest('.pn-kiri')) lb._geser(-1);
      else if (e.target.closest('.pn-kanan')) lb._geser(1);
      else if (e.target.closest('.pn-tutup') || e.target === lb) lb._tutup();
    });
    let x0 = null;
    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) lb._geser(dx < 0 ? 1 : -1);
    });
  }
  const img = lb.querySelector('img'), ket = lb.querySelector('.pn-ket'), no = lb.querySelector('.pn-no');
  const tampil = () => {
    const f = fotos[i];
    img.src = f.url; img.alt = f.ket || '';
    ket.textContent = [f.ket, kredit ? `(Foto: ${kredit})` : ''].filter(Boolean).join(' ');
    no.textContent = fotos.length > 1 ? `${i + 1} / ${fotos.length}` : '';
    lb.querySelectorAll('.pn-geser').forEach(bt => { bt.hidden = fotos.length < 2; });
  };
  const geser = d => { i = (i + d + fotos.length) % fotos.length; tampil(); };
  const sebelumFokus = document.activeElement;
  const tutup = () => {
    lb.classList.remove('on'); document.body.style.overflow = '';
    document.removeEventListener('keydown', tombol); sebelumFokus?.focus?.();
  };
  const tombol = e => {
    if (e.key === 'Escape') tutup();
    if (e.key === 'ArrowRight') geser(1);
    if (e.key === 'ArrowLeft') geser(-1);
  };
  lb._geser = geser;
  lb._tutup = tutup;
  document.addEventListener('keydown', tombol);
  tampil();
  lb.classList.add('on'); document.body.style.overflow = 'hidden';
  lb.querySelector('.pn-tutup').focus();
}

async function bacaBerita(sb, id) {
  $('#berita-daftar').hidden = true;
  $('#berita-baca').hidden = false;
  $('#berita-head').classList.add('slim');
  $('#berita-h1')?.remove();
  $('#berita-lead')?.remove();
  const crumb = $('#berita-crumb');
  crumb.innerHTML = '<a href="berita.html">Berita</a>';
  const el = $('#berita-detail');
  const { data: b, error } = await sb.from('berita').select('*').eq('id', id).maybeSingle();
  if (error || !b) {
    el.innerHTML = '<h1>Berita tidak ditemukan</h1><p class="lead">Berita ini tidak ada atau belum diterbitkan.</p><a class="more" href="berita.html">← Semua berita</a>';
    return;
  }
  document.title = `${b.judul} – BUM Desa Bahtera Nusantara`;
  const linkRubrik = b.kategori ? `<a href="berita.html?kategori=${encodeURIComponent(b.kategori)}">${esc(b.kategori)}</a>` : '';
  crumb.innerHTML = `<a href="berita.html">Berita</a>${linkRubrik ? ` / ${linkRubrik}` : ''}`;

  const tautan = `${location.origin}${location.pathname}?id=${encodeURIComponent(b.id)}`;
  const foto = safeUrl(b.foto_url);
  const kata = String(b.isi || '').trim().split(/\s+/).filter(Boolean).length;
  const menit = Math.max(1, Math.round(kata / 200));
  const byline = [b.penulis ? `Penulis: <b>${esc(b.penulis)}</b>` : '', b.editor ? `Editor: <b>${esc(b.editor)}</b>` : ''].filter(Boolean).join('<span class="sep">·</span>');
  const waktu = [hariTanggal(b.tanggal), jamWIB(b.jam)].filter(Boolean).join(' | ');

  // Paragraf isi; paragraf pertama diawali dateline, mis. "KARANG BAHAGIA –"
  const para = String(b.isi || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean).map(t => esc(t).replace(/\n/g, '<br>'));
  if (para.length && b.lokasi) para[0] = `<strong class="dateline">${esc(b.lokasi.toUpperCase())} –</strong> ${para[0]}`;
  const tags = (Array.isArray(b.tag) ? b.tag : []).map(t => String(t).trim()).filter(Boolean);
  const keterangan = [b.foto_keterangan ? esc(b.foto_keterangan) : '', b.foto_kredit ? `<span class="kredit">(Foto: ${esc(b.foto_kredit)})</span>` : ''].filter(Boolean).join(' ');
  // Semua foto: utama + tambahan (dipakai galeri & penampil foto)
  const semuaFoto = [];
  if (foto) semuaFoto.push({ url: foto, ket: b.foto_keterangan || '' });
  (Array.isArray(b.foto_lain) ? b.foto_lain : []).forEach(x => { const u = safeUrl(x?.url); if (u) semuaFoto.push({ url: u, ket: x.keterangan || '' }); });
  const galeri = semuaFoto.length > 1 ? `
    <section class="galeri-berita" aria-label="Galeri foto">
      <h2>Galeri foto <small>${semuaFoto.length} foto</small></h2>
      <div class="gb-grid">${semuaFoto.map((f, i) => `
        <button type="button" class="gb-item" data-foto="${i}" aria-label="Perbesar foto ${i + 1}${f.ket ? ': ' + esc(f.ket) : ''}">
          <img src="${esc(f.url)}" alt="${esc(f.ket)}" loading="lazy">
        </button>`).join('')}</div>
      ${b.foto_kredit ? `<p class="gb-kredit">Foto: ${esc(b.foto_kredit)}</p>` : ''}
    </section>` : '';

  el.innerHTML = `
    ${linkRubrik ? `<p class="rubrik-atas">${linkRubrik}</p>` : ''}
    <h1>${esc(b.judul)}</h1>
    ${b.ringkasan ? `<p class="teras">${esc(b.ringkasan)}</p>` : ''}
    <div class="byline">
      ${byline ? `<p>${byline}</p>` : ''}
      <p><time datetime="${esc(b.tanggal)}${b.jam ? 'T' + esc(String(b.jam).slice(0, 5)) : ''}">${esc(waktu)}</time><span class="sep">·</span>${menit} menit baca</p>
    </div>
    ${bagiBerita(b.judul, tautan)}
    ${foto ? `<figure class="foto-utama"><button type="button" class="fu-perbesar" data-foto="0" aria-label="Perbesar foto"><img src="${esc(foto)}" alt="${esc(b.foto_keterangan || b.judul)}"></button>${keterangan ? `<figcaption>${keterangan}</figcaption>` : ''}</figure>` : ''}
    <div class="isi-berita">${para.length ? para.map(t => `<p>${t}</p>`).join('') : `<p>${esc(b.ringkasan || '')}</p>`}</div>
    ${galeri}
    ${tags.length ? `<p class="tags"><span>Tag:</span> ${tags.map(t => `<a href="berita.html?tag=${encodeURIComponent(t)}">#${esc(t)}</a>`).join(' ')}</p>` : ''}
    ${bagiBerita(b.judul, tautan)}
    <a class="more" href="berita.html">← Semua berita</a>`;

  el.addEventListener('click', e => {
    const t = e.target.closest('[data-foto]');
    if (t) bukaPenampil(semuaFoto, +t.dataset.foto, b.foto_kredit);
  });
  el.addEventListener('click', async e => {
    const tombol = e.target.closest('.bagi-salin');
    if (!tombol) return;
    try { await navigator.clipboard.writeText(tombol.dataset.url); }
    catch { window.prompt('Salin tautan berita ini:', tombol.dataset.url); return; }
    const label = tombol.querySelector('span');
    label.textContent = 'Tautan disalin';
    setTimeout(() => { label.textContent = 'Salin tautan'; }, 2000);
  });

  // Baca juga: utamakan rubrik yang sama
  const lain = await sb.from('berita').select('*').eq('terbit', true).neq('id', b.id)
    .order('tanggal', { ascending: false }).order('dibuat', { ascending: false }).limit(8);
  if (!lain.error && lain.data?.length) {
    const urut = [...lain.data].sort((x, y) => (y.kategori === b.kategori && b.kategori ? 1 : 0) - (x.kategori === b.kategori && b.kategori ? 1 : 0));
    $('#berita-lain-list').innerHTML = urut.slice(0, 3).map(barisBerita).join('');
    $('#berita-lain').hidden = false;
  }
}

async function muatGaleri(sb) {
  const el = $('#galeri');
  if (!el) return;
  const { data, error } = await sb.from('galeri').select('*').order('dibuat', { ascending: false });
  if (error || !data || !data.length) return;
  el.innerHTML = data.map(g => {
    const foto = safeUrl(g.foto_url);
    if (!foto) return '';
    return `<figure data-k="${esc(g.kategori)}" data-src="${esc(foto)}"><img src="${esc(foto)}" alt="${esc(g.keterangan)}" loading="lazy"><figcaption>${esc(g.keterangan)}</figcaption></figure>`;
  }).join('');
  if (window.applyGalleryFilter) window.applyGalleryFilter();

  // Lightbox sederhana
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.innerHTML = '<img alt=""><p></p>';
  document.body.appendChild(lb);
  lb.addEventListener('click', () => lb.classList.remove('on'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
  el.addEventListener('click', e => {
    const fig = e.target.closest('figure[data-src]');
    if (!fig) return;
    lb.querySelector('img').src = fig.dataset.src;
    lb.querySelector('p').textContent = fig.querySelector('figcaption')?.textContent || '';
    lb.classList.add('on');
  });
}

// Dokumen: kelompok "legalitas" tampil sebagai kartu di bagian Legalitas & administrasi,
// sisanya (laporan keuangan & lainnya) sebagai daftar di bagian Laporan & dokumen.
const tipeBerkas = url => {
  const ext = String(url || '').split('?')[0].split('.').pop().toLowerCase();
  return ext === 'pdf' ? 'PDF' : ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? 'Gambar' : '';
};

function kartuDokumen(d) {
  const url = safeUrl(d.file_url);
  const tipe = tipeBerkas(url);
  const isi = tipe === 'Gambar'
    ? `<img src="${esc(url)}" alt="" loading="lazy">`
    : tipe === 'PDF'
      ? `<canvas data-pdf="${esc(url)}" aria-hidden="true"></canvas><span class="dp-status">Memuat pratinjau…</span>`
      : '<span class="dp-status">Pratinjau tidak tersedia</span>';
  const pratinjau = url
    ? `<a class="dok-pratinjau${tipe === 'PDF' ? ' pdf' : ''}" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Buka dokumen ${esc(d.judul)}">${isi}</a>`
    : '';
  return `<article class="dok-card">
    ${pratinjau}
    <span class="dok-jenis">${esc(d.jenis || 'Dokumen')}</span>
    <h3>${esc(d.judul)}</h3>
    ${d.nomor ? `<p class="dok-nomor">${esc(d.nomor)}</p>` : ''}
    ${d.tanggal_terbit ? `<p class="dok-tgl">Terbit ${esc(tanggalID(d.tanggal_terbit))}</p>` : ''}
    ${d.keterangan ? `<p class="dok-ket">${esc(d.keterangan)}</p>` : ''}
    ${url ? `<a class="btn line small" href="${esc(url)}" target="_blank" rel="noopener">Lihat dokumen${tipe ? ` <span class="dok-tipe">${tipe}</span>` : ''}</a>` : ''}
  </article>`;
}

function barisDokumen(d) {
  const url = safeUrl(d.file_url);
  const info = [d.jenis, d.nomor, d.tanggal_terbit ? tanggalID(d.tanggal_terbit) : '', d.keterangan].filter(Boolean).join(' · ');
  return `<div class="doc"><div><b>${esc(d.judul)}</b>${info ? `<small>${esc(info)}</small>` : ''}</div>
    ${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Unduh</a>` : ''}</div>`;
}

// ---------- pratinjau halaman pertama PDF (PDF.js dimuat hanya bila diperlukan) ----------
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
let pdfjsJanji = null;
function muatPdfjs() {
  if (!pdfjsJanji) {
    pdfjsJanji = import(PDFJS + 'pdf.min.mjs').then(lib => {
      lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
      return lib;
    });
  }
  return pdfjsJanji;
}

async function gambarHalamanPdf(canvas) {
  const wadah = canvas.closest('.dok-pratinjau');
  const status = wadah.querySelector('.dp-status');
  try {
    const lib = await muatPdfjs();
    const pdf = await lib.getDocument({ url: canvas.dataset.pdf, disableAutoFetch: true }).promise;
    const hal = await pdf.getPage(1);
    const dasar = hal.getViewport({ scale: 1 });
    const lebar = Math.max(240, wadah.clientWidth) * Math.min(2, window.devicePixelRatio || 1);
    const vp = hal.getViewport({ scale: lebar / dasar.width });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    await hal.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    status?.remove();
    wadah.classList.add('siap');
    pdf.destroy();
  } catch (e) {
    console.warn('Pratinjau PDF gagal', e);
    canvas.remove();
    if (status) status.textContent = 'PDF · ketuk untuk membuka';
    wadah.classList.add('gagal');
  }
}

function pratinjauPdf(root) {
  const daftar = [...root.querySelectorAll('canvas[data-pdf]')];
  if (!daftar.length) return;
  if (!('IntersectionObserver' in window)) { daftar.forEach(gambarHalamanPdf); return; }
  const io = new IntersectionObserver(entri => entri.forEach(en => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    gambarHalamanPdf(en.target);
  }), { rootMargin: '200px' });
  daftar.forEach(c => io.observe(c));
}

async function muatDokumen(sb) {
  const daftar = $('#dokumen-list');
  const legal = $('#legal-list');
  if (!daftar && !legal) return;
  const { data, error } = await sb.from('dokumen').select('*').order('urutan').order('dibuat', { ascending: false });
  if (error || !data) return;
  const kelompok = d => d.kategori || 'keuangan';
  const legalitas = data.filter(d => kelompok(d) === 'legalitas');
  const lainnya = data.filter(d => kelompok(d) !== 'legalitas');
  if (legal && legalitas.length) {
    legal.innerHTML = legalitas.map(kartuDokumen).join('');
    pratinjauPdf(legal);
  }
  if (daftar && lainnya.length) daftar.innerHTML = lainnya.map(barisDokumen).join('');
}


function paragraf(teks) {
  return String(teks || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean)
    .map(t => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
}

const unitUrl = u => `unit.html?u=${encodeURIComponent(slug(u.nama))}`;
const statusUnit = u => u.status ? `<span class="status ${STATUS_KELAS[u.status_jenis] || 's-run'}">${esc(u.status)}</span>` : '';
const ringkas_ = t => ringkas(t, 120);

async function muatUnitUsaha(sb) {
  const ringkasEl = $('#unit-ringkas');
  const list = $('#unit-list');
  const halaman = $('#unit-page');
  const jumlah = document.querySelectorAll('[data-bind="jumlah-unit"]');
  if (!ringkasEl && !list && !halaman && !jumlah.length) return;
  const { data, error } = await sb.from('unit_usaha').select('*').eq('tampil', true).order('urutan').order('dibuat');
  const units = (!error && data) ? data : [];
  if (error || !data) { unitGagal(); return; }
  jumlah.forEach(el => { el.textContent = `${units.length} bidang`; });

  if (ringkasEl) {
    ringkasEl.innerHTML = units.length ? units.slice(0, 6).map((u, i) => `
      <a class="unit-row" href="${unitUrl(u)}"><span class="no">${nomor(i)}</span><div class="name"><h3>${esc(u.nama)}</h3>${statusUnit(u)}</div><p>${esc(u.ringkasan || ringkas_(u.deskripsi))}</p></a>`).join('')
      : '<p class="empty">Belum ada unit usaha yang ditampilkan.</p>';
  }
  if (list) {
    // Link lama (usaha.html#perikanan atau #perikanan-nama-lokasi) diarahkan ke halaman unit
    const hash = decodeURIComponent(location.hash.slice(1));
    const tujuan = hash && units.find(u => hash === slug(u.nama) || hash.startsWith(slug(u.nama) + '-'));
    if (tujuan) { location.replace(unitUrl(tujuan) + (hash === slug(tujuan.nama) ? '' : '#' + encodeURIComponent(hash))); return; }

    const lokasiPer = await muatLokasi(sb, units.map(u => u.id));
    list.innerHTML = units.length ? units.map((u, i) => kartuUnit(u, i, lokasiPer[u.id] || [])).join('')
      : '<p class="empty">Belum ada unit usaha yang ditampilkan.</p>';
  }
  if (halaman) await isiHalamanUnit(sb, units);
}

function unitGagal() {
  const pesan = '<p class="empty">Daftar unit usaha belum dapat dimuat. Silakan muat ulang halaman atau hubungi kami lewat WhatsApp.</p>';
  ['#unit-ringkas', '#unit-list', '#unit-page'].forEach(sel => { const el = $(sel); if (el) el.innerHTML = pesan; });
}

function ringkasLokasi(u, lokasi) {
  if (!lokasi.length) return '';
  const kecil = (u.istilah || 'Kolam').trim().toLowerCase();
  const semua = lokasi.flatMap(l => l.wadah || []);
  const p = ringkasPanen(semua);
  return [`${lokasi.length} lokasi`, `${semua.length} ${kecil}`, p.total ? `± ${kg(p.total)}` : ''].filter(Boolean).join(' · ');
}

function kartuUnit(u, i, lokasi) {
  const foto = safeUrl(u.foto_url);
  const meta = ringkasLokasi(u, lokasi);
  return `
      <a class="unit-card" href="${unitUrl(u)}">
        ${foto ? `<div class="uc-foto"><img src="${esc(foto)}" alt="" loading="lazy"></div>` : ''}
        <div class="uc-body">
          <span class="no">${nomor(i)}</span>
          <h2>${esc(u.nama)}</h2>
          ${statusUnit(u)}
          <p>${esc(u.ringkasan || ringkas_(u.deskripsi))}</p>
          ${meta ? `<span class="uc-meta">${esc(meta)}</span>` : ''}
          <span class="uc-more">Lihat detail <span aria-hidden="true">→</span></span>
        </div>
      </a>`;
}

async function isiHalamanUnit(sb, units) {
  const el = $('#unit-page');
  const kunci = new URLSearchParams(location.search).get('u') || '';
  const u = units.find(x => slug(x.nama) === kunci || x.id === kunci);
  if (!u) {
    $('#unit-judul').textContent = 'Unit usaha tidak ditemukan';
    $('#unit-crumb').textContent = 'Tidak ditemukan';
    el.innerHTML = '<p class="lead">Unit usaha ini tidak ada atau sudah tidak ditampilkan.</p><a class="more" href="usaha.html">Lihat semua unit usaha</a>';
    return;
  }
  document.title = `${u.nama} – BUM Desa Bahtera Nusantara`;
  $('#unit-judul').textContent = u.nama;
  $('#unit-crumb').textContent = u.nama;
  $('#unit-status').innerHTML = statusUnit(u);
  const lead = $('#unit-lead');
  if (u.ringkasan) lead.textContent = u.ringkasan; else lead.remove();

  const lokasiPer = await muatLokasi(sb, [u.id]);
  const lokasi = lokasiPer[u.id] || [];
  const fakta = (Array.isArray(u.fakta) ? u.fakta : []).filter(f => f && (f.label || f.nilai));
  const foto = safeUrl(u.foto_url);
  const isi = paragraf(u.deskripsi);
  el.innerHTML = `
      <article class="unit-detail" id="${esc(slug(u.nama))}">
        <div class="side"><h2>Tentang unit</h2>${ringkasLokasi(u, lokasi) ? `<p class="note">${esc(ringkasLokasi(u, lokasi))}</p>` : ''}</div>
        <div class="main">
          ${foto ? `<div class="foto"><img src="${esc(foto)}" alt="${esc(u.nama)}" loading="lazy"></div>` : ''}
          ${isi}
          ${fakta.length ? `<div class="facts">${fakta.map(f => `<div><small>${esc(f.label)}</small><b>${esc(f.nilai)}</b></div>`).join('')}</div>` : ''}
          <a class="btn wa" href="#" data-wa="${esc(u.wa_pesan || `Halo BUM Desa Bahtera Nusantara, saya ingin bertanya tentang ${u.nama}.`)}">${WA_ICON}Tanya lewat WhatsApp</a>
        </div>
        ${daftarLokasi(u, lokasi)}
      </article>`;
  aktifkanLokasi(el);
  if (location.hash) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && target.tagName === 'DETAILS') target.open = true;
    target?.scrollIntoView();
  }

  const lain = units.filter(x => x.id !== u.id);
  if (lain.length) {
    $('#unit-lain-list').innerHTML = lain.map((x, i) => `
      <a class="unit-row" href="${unitUrl(x)}"><span class="no">${nomor(units.indexOf(x))}</span><div class="name"><h3>${esc(x.nama)}</h3>${statusUnit(x)}</div><p>${esc(x.ringkasan || ringkas_(x.deskripsi))}</p></a>`).join('');
    $('#unit-lain').hidden = false;
  }
}

// ---------- lokasi usaha (kolam / kandang / petak) ----------
async function muatLokasi(sb, unitIds) {
  if (!unitIds.length) return {};
  const { data, error } = await sb.from('lokasi').select('*, wadah(*)')
    .in('unit_id', unitIds).eq('tampil', true).order('urutan').order('dibuat');
  if (error || !data) return {}; // tabel belum dibuat: halaman tetap tampil tanpa lokasi
  const per = {};
  data.forEach(l => { (per[l.unit_id] ||= []).push(l); });
  return per;
}

const unik = arr => [...new Set(arr.map(x => String(x || '').trim()).filter(Boolean))];
const angkaID = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const kg = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? '' : `${angkaID.format(Number(v))} kg`;
const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// Ringkasan panen satu lokasi: total estimasi kg dan tanggal panen terdekat (yang belum lewat)
function ringkasPanen(w) {
  const angka = w.map(x => Number(x.estimasi_kg)).filter(n => !isNaN(n) && n > 0);
  const total = w.reduce((t, x) => t + (Number(x.estimasi_kg) > 0 ? Number(x.estimasi_kg) : 0), 0);
  const tgl = w.map(x => x.estimasi_panen).filter(Boolean).sort();
  const depan = tgl.find(t => t >= hariIni()) || '';
  return { total: angka.length ? total : 0, terdekat: depan };
}

function daftarLokasi(u, lokasi) {
  if (!lokasi.length) return '';
  const istilah = (u.istilah || 'Kolam').trim();
  const kecil = istilah.toLowerCase();
  const total = lokasi.reduce((n, l) => n + (l.wadah || []).length, 0);
  return `
        <div class="lokasi-wrap">
          <h3 class="lokasi-head">Lokasi ${esc(kecil)} <small>${lokasi.length} lokasi · ${total} ${esc(kecil)}</small></h3>
          <div class="lokasi-list">${lokasi.map(l => kartuLokasi(u, l, istilah)).join('')}</div>
        </div>`;
}

function kartuLokasi(u, l, istilah) {
  const kecil = istilah.toLowerCase();
  const labelKom = (u.label_komoditas || 'Jenis ikan').trim();
  const w = [...(l.wadah || [])].sort((a, b) => (a.urutan - b.urutan) || String(a.dibuat).localeCompare(String(b.dibuat)));
  const kom = unik(w.map(x => x.komoditas));
  const jenis = unik(w.map(x => x.jenis));
  const metode = unik(w.map(x => x.metode));
  const panen = ringkasPanen(w);
  const foto = safeUrl(l.foto_url);
  const mp = mapsInfo(l.maps);
  const id = `${slug(u.nama)}-${slug(l.nama)}`;
  const st = l.status ? `<span class="status ${STATUS_KELAS[l.status_jenis] || 's-run'}">${esc(l.status)}</span>` : '';
  const baris = (label, nilai) => nilai ? `<div><dt>${esc(label)}</dt><dd>${esc(nilai)}</dd></div>` : '';
  const tabel = w.length ? `
            <div class="wadah-scroll"><table class="wadah">
              <thead><tr><th>${esc(istilah)}</th><th>Jenis ${esc(kecil)}</th><th>Ukuran</th><th>Metode budidaya</th><th>${esc(labelKom)}</th><th>Estimasi panen</th><th>Perkiraan tanggal panen</th></tr></thead>
              <tbody>${w.map((x, i) => `<tr>
                <td data-label="${esc(istilah)}"><b>${esc(x.nama || `${istilah} ${i + 1}`)}</b></td>
                <td data-label="Jenis ${esc(kecil)}">${esc(x.jenis) || '–'}</td>
                <td data-label="Ukuran">${esc(x.ukuran) || '–'}</td>
                <td data-label="Metode budidaya">${esc(x.metode) || '–'}</td>
                <td data-label="${esc(labelKom)}">${esc(x.komoditas) || '–'}</td>
                <td data-label="Estimasi panen" class="num">${esc(kg(x.estimasi_kg)) || '–'}</td>
                <td data-label="Perkiraan tanggal panen">${esc(tanggalID(x.estimasi_panen)) || '–'}</td></tr>`).join('')}</tbody>
            </table></div>` : `<p class="note">Belum ada data ${esc(kecil)} di lokasi ini.</p>`;
  const peta = (mp.embed || mp.link) ? `
            <div class="l-map${mp.embed ? '' : ' no-embed'}">
              ${mp.embed ? `<iframe data-src="${esc(mp.embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Peta ${esc(l.nama)}" allowfullscreen></iframe>` : ''}
              ${mp.link ? `<a class="btn line small" href="${esc(mp.link)}" target="_blank" rel="noopener">Buka di Google Maps</a>` : ''}
            </div>` : '';
  return `
          <details class="lokasi" id="${esc(id)}">
            <summary>
              <span class="l-title"><b>${esc(l.nama)}</b><small>${w.length} ${esc(kecil)}${kom.length ? ` · ${esc(kom.join(', '))}` : ''}${panen.total ? ` · ± ${esc(kg(panen.total))}` : ''}</small></span>
              ${st}
              <span class="l-chev" aria-hidden="true"></span>
            </summary>
            <div class="l-body">
              <div class="l-info">
                ${foto ? `<div class="l-foto"><img src="${esc(foto)}" alt="Lokasi ${esc(l.nama)}" loading="lazy"></div>` : ''}
                <dl class="l-dl">
                  ${baris('Pengelola', l.pengelola)}
                  ${baris(`Jumlah ${kecil}`, String(w.length))}
                  ${baris(`Jenis ${kecil}`, jenis.join(', '))}
                  ${baris('Metode budidaya', metode.join(', '))}
                  ${baris(labelKom, kom.join(', '))}
                  ${baris('Estimasi hasil panen', panen.total ? `± ${kg(panen.total)}` : '')}
                  ${baris('Panen terdekat', panen.terdekat ? tanggalID(panen.terdekat) : '')}
                </dl>
              </div>
              ${l.keterangan ? `<div class="l-ket">${paragraf(l.keterangan)}</div>` : ''}
              ${tabel}
              ${peta}
            </div>
          </details>`;
}

// Peta dimuat saat kartu dibuka; alamat halaman ikut berubah agar bisa dibagikan
function aktifkanLokasi(root) {
  root.addEventListener('toggle', e => {
    const d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('lokasi') || !d.open) return;
    d.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
    history.replaceState(null, '', '#' + d.id);
  }, true);
}
async function muatTransparansi(sb) {
  const tabel = $('#ringkasan-tabel');
  if (!tabel && !document.querySelector('[data-bind="tr-catatan"]')) return;
  const { data, error } = await sb.from('pengaturan').select('nilai').eq('kunci', 'transparansi').maybeSingle();
  if (error || !data) return;
  const t = data.nilai || {};
  const kolom = Array.isArray(t.kolom) ? t.kolom : [];
  const baris = Array.isArray(t.baris) ? t.baris : [];
  // Tabel hanya ditampilkan bila sudah ada angka yang diisi admin
  const adaAngka = baris.some(b => (Array.isArray(b.nilai) ? b.nilai : []).some(v => String(v ?? '').trim()));
  if (adaAngka) setText('tr-catatan', t.catatan || 'Ringkasan keuangan berdasarkan laporan pertanggungjawaban yang telah disahkan.');
  else setText('tr-catatan', t.catatan);
  if (!tabel || !adaAngka) return;
  tabel.closest('.table-scroll').hidden = false;
  tabel.innerHTML = `<thead><tr><th>Uraian</th>${kolom.map(k => `<th style="text-align:right">${esc(k)}</th>`).join('')}</tr></thead>
    <tbody>${baris.map(b => {
      const v = Array.isArray(b.nilai) ? b.nilai : [];
      const w = x => b.tebal ? `<b>${x}</b>` : x;
      return `<tr><td>${w(esc(b.uraian))}</td>${kolom.map((_, i) => `<td class="num">${w(esc(v[i] ?? '') || '–')}</td>`).join('')}</tr>`;
    }).join('')}</tbody>`;
}

(async () => {
  let sb;
  try { sb = await getClient(); } catch (e) { console.warn('Supabase tidak dapat dimuat', e); unitGagal(); return; }
  if (!sb) {
    const d = $('#berita-detail');
    if (d) d.innerHTML = '<p class="lead">Berita belum tersedia.</p>';
    const bs = $('#berita-semua');
    if (bs) bs.innerHTML = '<p class="empty">Berita belum dapat dimuat.</p>';
    unitGagal();
    return;
  }
  const tugas = [muatPengaturan, muatPengurus, muatBerita, muatHalamanBerita, muatGaleri, muatDokumen, muatUnitUsaha, muatTransparansi];
  await Promise.all(tugas.map(f => f(sb).catch(e => console.warn(f.name, e))));
})();
