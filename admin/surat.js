// Pembuat surat keluar BUM Desa: contoh isi per jenis, nomor otomatis, kop surat,
// pratinjau A4, cetak / simpan PDF, dan arsip (tabel `surat`, hanya bisa dibaca admin).
import { esc, tanggalID, waLocal } from '../js/sb.js';

const $ = (s) => document.querySelector(s);
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// bentuk 'surat' = surat dinas (nomor, sifat, lampiran, perihal, kepada);
// bentuk 'judul' = surat bertajuk di tengah (Surat Tugas, Surat Keterangan)
export const JENIS = {
  undangan: {
    nama: 'Undangan', kode: 'UND', bentuk: 'surat', acara: true, perihal: 'Undangan [nama kegiatan]',
    isi: 'Dengan hormat,\n\nSehubungan dengan [maksud kegiatan], kami mengundang Bapak/Ibu/Saudara untuk hadir pada:',
    penutup: 'Mengingat pentingnya acara tersebut, kami sangat mengharapkan kehadiran Bapak/Ibu/Saudara tepat pada waktunya. Atas perhatian dan kehadirannya, kami ucapkan terima kasih.',
  },
  permohonan: {
    nama: 'Permohonan', kode: 'PMH', bentuk: 'surat', perihal: 'Permohonan [hal yang dimohon]',
    isi: 'Dengan hormat,\n\nYang bertanda tangan di bawah ini, Direktur BUM Desa Bahtera Nusantara Desa Karang Bahagia, dengan ini mengajukan permohonan [hal yang dimohon] kepada Bapak/Ibu.\n\n[Uraikan latar belakang dan kebutuhan secara singkat.]',
    penutup: 'Demikian surat permohonan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
  },
  pemberitahuan: {
    nama: 'Pemberitahuan', kode: 'PBT', bentuk: 'surat', perihal: 'Pemberitahuan [hal]',
    isi: 'Dengan hormat,\n\nBersama surat ini kami memberitahukan bahwa [isi pemberitahuan].',
    penutup: 'Demikian pemberitahuan ini kami sampaikan. Atas perhatiannya, kami ucapkan terima kasih.',
  },
  tugas: {
    nama: 'Surat Tugas', kode: 'ST', bentuk: 'judul', judul: 'SURAT TUGAS', perihal: '',
    isi: 'Yang bertanda tangan di bawah ini, Direktur BUM Desa Bahtera Nusantara Desa Karang Bahagia, menugaskan kepada:\n\nNama : [nama]\nJabatan : [jabatan]\n\nUntuk [uraian tugas] pada [hari, tanggal] bertempat di [tempat].',
    penutup: 'Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.',
  },
  keterangan: {
    nama: 'Surat Keterangan', kode: 'KET', bentuk: 'judul', judul: 'SURAT KETERANGAN', perihal: '',
    isi: 'Yang bertanda tangan di bawah ini, Direktur BUM Desa Bahtera Nusantara Desa Karang Bahagia, menerangkan bahwa:\n\nNama : [nama]\nAlamat : [alamat]\n\n[Isi keterangan].',
    penutup: 'Demikian surat keterangan ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.',
  },
  umum: {
    nama: 'Umum', kode: 'UM', bentuk: 'surat', perihal: '',
    isi: 'Dengan hormat,\n\n',
    penutup: 'Demikian surat ini kami sampaikan. Atas perhatiannya, kami ucapkan terima kasih.',
  },
};

const BAWAAN = {
  kode: 'BUMDES-BN', tempat: 'Karang Bahagia',
  ttd_nama: 'Johandi', ttd_jabatan: 'Direktur',
  mengetahui_nama: 'Caum', mengetahui_jabatan: 'Kepala Desa Karang Bahagia',
  website: 'www.bahteranusantara.web.id',
};

const pad3 = n => String(n).padStart(3, '0');
const hariTanggal = iso => {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${tanggalID(iso)}`;
};
const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function buatNomor(urut, jenis, tanggal, kode) {
  const [y, m] = String(tanggal || hariIni()).split('-').map(Number);
  return `${pad3(urut)}/${(JENIS[jenis] || JENIS.umum).kode}/${kode || BAWAAN.kode}/${ROMAWI[(m || 1) - 1]}/${y}`;
}

// ---------- tampilan surat (HTML lengkap, dipakai pratinjau & cetak) ----------
// Paragraf; blok yang semua barisnya "Label : isi" dirapikan menjadi tabel
function paragrafSurat(teks) {
  return String(teks || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean).map(blok => {
    const baris = blok.split('\n');
    const pola = /^(.{1,40}?)\s+:\s+(.*)$/;
    if (baris.every(b => pola.test(b.trim()))) {
      return `<table class="rinci">${baris.map(b => { const [, l, v] = b.trim().match(pola); return `<tr><td>${esc(l)}</td><td>:</td><td>${esc(v)}</td></tr>`; }).join('')}</table>`;
    }
    return `<p>${baris.map(esc).join('<br>')}</p>`;
  }).join('');
}
const tandai = html => html.replace(/\[([^\]<]{1,80})\]/g, '<mark>[$1]</mark>');

export function suratHTML(d, kop, { cetak = false } = {}) {
  const j = JENIS[d.jenis] || JENIS.umum;
  const tgl = `${esc(d.tempat || BAWAAN.tempat)}, ${esc(tanggalID(d.tanggal))}`;
  const a = d.acara || {};
  const acara = j.acara && (a.tanggal || a.waktu || a.tempat || a.acara) ? `<table class="rinci acara">
      ${a.tanggal ? `<tr><td>Hari, tanggal</td><td>:</td><td>${esc(hariTanggal(a.tanggal))}</td></tr>` : ''}
      ${a.waktu ? `<tr><td>Waktu</td><td>:</td><td>${esc(a.waktu)}</td></tr>` : ''}
      ${a.tempat ? `<tr><td>Tempat</td><td>:</td><td>${esc(a.tempat)}</td></tr>` : ''}
      ${a.acara ? `<tr><td>Acara</td><td>:</td><td>${esc(a.acara)}</td></tr>` : ''}
    </table>` : '';
  const ttd = (judul, nama, jabatan) => `<div class="blok">${judul}<div class="ruang"></div><div class="nama">${esc(nama || '……………………')}</div></div>`;
  const kanan = ttd(`${d.jenis && j.bentuk === 'judul' ? '' : 'Hormat kami,<br>'}BUM Desa Bahtera Nusantara<br>${esc(d.ttd_jabatan || '')},`, d.ttd_nama);
  const kiri = d.mengetahui_nama || d.mengetahui_jabatan ? ttd(`Mengetahui,<br>${esc(d.mengetahui_jabatan || '')}`, d.mengetahui_nama) : '';
  const tembusan = String(d.tembusan || '').split('\n').map(t => t.trim()).filter(Boolean);
  const kepada = String(d.kepada || '').split('\n').map(t => t.trim()).filter(Boolean);

  let isi = `
    <div class="kop">
      <img src="${esc(kop.logo)}" alt="">
      <div class="tk">
        <div class="t1">BADAN USAHA MILIK DESA</div>
        <div class="t2">BAHTERA NUSANTARA</div>
        <div class="t3">Desa Karang Bahagia, Kecamatan Karang Bahagia, Kabupaten Bekasi</div>
        <div class="t4">${esc(kop.alamat)}</div>
        <div class="t4 satu">${String(kop.kontak || '').split(' · ').filter(Boolean).map(x => `<span class="nw">${esc(x)}</span>`).join(' · ')}</div>
      </div>
    </div>`;
  if (j.bentuk === 'judul') {
    isi += `<div class="judul-surat"><div class="js">${esc(j.judul)}</div><div>Nomor: ${esc(d.nomor)}</div></div>`;
  } else {
    isi += `<div class="tgl">${tgl}</div>
    <table class="meta">
      <tr><td>Nomor</td><td>:</td><td>${esc(d.nomor)}</td></tr>
      <tr><td>Sifat</td><td>:</td><td>${esc(d.sifat || 'Biasa')}</td></tr>
      <tr><td>Lampiran</td><td>:</td><td>${esc(d.lampiran || '-')}</td></tr>
      <tr><td>Perihal</td><td>:</td><td><b>${esc(d.perihal)}</b></td></tr>
    </table>
    ${kepada.length ? `<div class="kepada">Kepada<br>${kepada.map(esc).join('<br>')}</div>` : ''}`;
  }
  isi += `<div class="badan">${paragrafSurat(d.isi)}${acara}${paragrafSurat(d.penutup)}</div>`;
  isi += j.bentuk === 'judul' ? `<div class="tgl kanan-ttd">${tgl}</div>` : '';
  isi += `<div class="ttd${kiri ? '' : ' tunggal'}">${kiri}${kanan}</div>`;
  if (tembusan.length) isi += `<div class="tembusan"><u>Tembusan:</u><ol>${tembusan.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>`;

  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc((d.nomor || 'Surat').replace(/\//g, '-'))} ${esc(d.perihal || j.nama)}</title>
<style>
@page{size:A4;margin:15mm 20mm 20mm 25mm}
*{box-sizing:border-box}
html,body{margin:0;background:${cetak ? '#e9e5dc' : '#fff'}}
body{font-family:"Times New Roman",Times,"Liberation Serif","Noto Serif",serif;font-size:12pt;line-height:1.5;color:#000}
.hal{width:210mm;min-height:297mm;margin:${cetak ? '16px auto' : '0'};padding:15mm 20mm 20mm 25mm;background:#fff;${cetak ? 'box-shadow:0 2px 12px rgba(0,0,0,.2);' : ''}}
.kop{display:flex;align-items:center;gap:16px;padding-bottom:8px;border-bottom:3px solid #000;position:relative}
.kop::after{content:"";position:absolute;left:0;right:0;bottom:-6px;border-bottom:1px solid #000}
.kop img{width:96px;height:auto;flex:none}
.kop .tk{flex:1;min-width:0;text-align:center;line-height:1.25}
.kop .t1{font-size:12pt;letter-spacing:.06em}
.kop .t2{font-size:19pt;font-weight:bold;letter-spacing:.04em}
.kop .t3{font-size:11pt}
.kop .t4{font-size:9.5pt}
.kop .nw{white-space:nowrap}
.kop .satu{white-space:nowrap}
.tgl{text-align:right;margin:22px 0 12px}
table{border-collapse:collapse}
td{vertical-align:top;padding:0 6px 0 0}
table.meta td:first-child{width:80px}
.kepada{margin:16px 0 4px}
.judul-surat{text-align:center;margin:24px 0 16px}
.judul-surat .js{font-weight:bold;font-size:13pt;text-decoration:underline;letter-spacing:.04em}
.badan{margin-top:14px;text-align:justify}
.badan p{margin:0 0 10px}
table.rinci{margin:2px 0 12px 32px}
table.rinci td:first-child{min-width:110px}
.ttd{display:flex;justify-content:space-between;align-items:stretch;gap:24px;margin-top:26px;page-break-inside:avoid}
.ttd.tunggal{justify-content:flex-end}
.ttd .blok{width:46%;text-align:center;display:flex;flex-direction:column}
.ttd .ruang{flex:1;min-height:76px}
.ttd .nama{font-weight:bold;text-decoration:underline}
.kanan-ttd{margin-top:22px;margin-bottom:0}
.tembusan{margin-top:26px;font-size:11pt}
.tembusan ol{margin:2px 0 0 18px;padding:0}
mark{background:${cetak ? 'transparent' : '#fff3a8'};color:inherit}
.bilah{position:sticky;top:0;display:flex;gap:8px;justify-content:center;padding:10px;background:#0c2a4d}
.bilah button{font:600 15px system-ui,sans-serif;padding:10px 18px;border-radius:999px;border:0;cursor:pointer}
.bilah .cetak{background:#1f6b45;color:#fff}
@media print{html,body{background:#fff}.hal{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}.bilah{display:none}mark{background:transparent}}
</style></head><body>
${cetak ? '<div class="bilah"><button class="cetak" onclick="print()">Cetak / Simpan PDF</button><button onclick="close()">Tutup</button></div>' : ''}
<div class="hal">${tandai(isi)}</div>
<script>(()=>{const b=document.querySelector('.kop .satu');if(!b)return;let f=9.5;while(b.scrollWidth>b.clientWidth+1&&f>7){f-=.25;b.style.fontSize=f+'pt'}})()</script>
${cetak ? '<script>addEventListener("load",()=>Promise.all([...document.images].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r}))).then(()=>setTimeout(()=>print(),300)))</script>' : ''}
</body></html>`;
}

// ---------- form, pratinjau, arsip ----------
export function pasangSurat({ getSb, toast, busy }) {
  let siapDb = true;
  let atur = { ...BAWAAN };
  let kop = { logo: new URL('../assets/logo.png', location.href).href, alamat: '', kontak: '' };
  // Baris kontak kop (satu baris): WhatsApp · Email dari pengaturan kontak, Website dari pengaturan 'surat'
  const kopSurat = () => ({ ...kop, kontak: [kop.kontak, atur.website ? `Website ${atur.website}` : ''].filter(Boolean).join(' · ') });
  let arsip = [];
  let nomorOtomatis = true;
  let jenisSebelum = 'undangan';

  $('#sr-jenis').innerHTML = Object.entries(JENIS).map(([k, j]) => `<option value="${k}">${esc(j.nama)}</option>`).join('');

  const nilai = () => ({
    jenis: $('#sr-jenis').value,
    nomor: $('#sr-nomor').value.trim(),
    tanggal: $('#sr-tanggal').value || hariIni(),
    tempat: $('#sr-tempat').value.trim(),
    sifat: $('#sr-sifat').value,
    lampiran: $('#sr-lampiran').value.trim() || '-',
    perihal: $('#sr-perihal').value.trim(),
    kepada: $('#sr-kepada').value,
    isi: $('#sr-isi').value,
    acara: { tanggal: $('#sr-acara-tgl').value, waktu: $('#sr-acara-waktu').value.trim(), tempat: $('#sr-acara-tempat').value.trim(), acara: $('#sr-acara-acara').value.trim() },
    penutup: $('#sr-penutup').value,
    ttd_nama: $('#sr-ttd-nama').value.trim(),
    ttd_jabatan: $('#sr-ttd-jabatan').value.trim(),
    mengetahui_nama: $('#sr-mengetahui-on').checked ? $('#sr-mt-nama').value.trim() : '',
    mengetahui_jabatan: $('#sr-mengetahui-on').checked ? $('#sr-mt-jabatan').value.trim() : '',
    tembusan: $('#sr-tembusan').value,
  });

  // Pratinjau A4 yang diperkecil sesuai lebar panel
  const frame = $('#sr-frame');
  let tunda;
  const pratinjau = () => {
    clearTimeout(tunda);
    tunda = setTimeout(() => {
      frame.srcdoc = suratHTML(nilai(), kopSurat());
    }, 120);
  };
  const skala = () => {
    const bingkai = frame.parentElement;
    if (!bingkai.clientWidth) return; // tab masih tersembunyi
    const s = Math.min(1, bingkai.clientWidth / 794);
    frame.style.transform = `scale(${s})`;
    const tinggi = (frame.contentDocument?.documentElement?.scrollHeight || 1123);
    frame.style.height = tinggi + 'px';
    bingkai.style.height = Math.ceil(tinggi * s) + 'px';
  };
  frame.addEventListener('load', skala);
  addEventListener('resize', skala);
  document.querySelector('.tabs button[data-tab="surat"]')?.addEventListener('click', () => requestAnimationFrame(skala));

  const terapkanBentuk = () => {
    const j = JENIS[$('#sr-jenis').value] || JENIS.umum;
    document.querySelectorAll('#f-surat [data-bentuk="surat"]').forEach(el => { el.hidden = j.bentuk !== 'surat'; });
    document.querySelectorAll('#f-surat [data-bentuk="undangan"]').forEach(el => { el.hidden = !j.acara; });
  };

  const isiContoh = (jenis) => {
    const j = JENIS[jenis];
    $('#sr-perihal').value = j.perihal;
    $('#sr-isi').value = j.isi;
    $('#sr-penutup').value = j.penutup;
  };

  async function nomorBerikut() {
    const sb = getSb();
    const tanggal = $('#sr-tanggal').value || hariIni();
    const y = Number(tanggal.slice(0, 4));
    let urut = 1;
    if (siapDb) {
      const { data, error } = await sb.from('surat').select('nomor_urut').gte('tanggal', `${y}-01-01`).lt('tanggal', `${y + 1}-01-01`)
        .order('nomor_urut', { ascending: false, nullsFirst: false }).limit(1);
      if (!error && data?.[0]?.nomor_urut) urut = data[0].nomor_urut + 1;
    }
    $('#sr-nomor').value = buatNomor(urut, $('#sr-jenis').value, tanggal, atur.kode);
    nomorOtomatis = true;
    pratinjau();
  }

  function resetSurat(jenis = 'undangan') {
    $('#f-surat').reset();
    $('#sr-id').value = '';
    $('#surat-title').textContent = 'Buat surat';
    $('#sr-jenis').value = jenis;
    jenisSebelum = jenis;
    $('#sr-tanggal').value = hariIni();
    $('#sr-tempat').value = atur.tempat;
    $('#sr-lampiran').value = '-';
    $('#sr-kepada').value = 'Yth. [Bapak/Ibu/Saudara …]\ndi\nTempat';
    $('#sr-ttd-nama').value = atur.ttd_nama;
    $('#sr-ttd-jabatan').value = atur.ttd_jabatan;
    $('#sr-mt-nama').value = atur.mengetahui_nama;
    $('#sr-mt-jabatan').value = atur.mengetahui_jabatan;
    $('#sr-mengetahui').hidden = true;
    isiContoh(jenis);
    terapkanBentuk();
    nomorBerikut();
  }

  function isiForm(s, { salin = false } = {}) {
    $('#sr-id').value = salin ? '' : s.id;
    $('#sr-jenis').value = JENIS[s.jenis] ? s.jenis : 'umum';
    jenisSebelum = $('#sr-jenis').value;
    $('#sr-tanggal').value = salin ? hariIni() : s.tanggal;
    $('#sr-nomor').value = salin ? '' : s.nomor;
    $('#sr-tempat').value = s.tempat || atur.tempat;
    $('#sr-sifat').value = s.sifat || 'Biasa';
    $('#sr-lampiran').value = s.lampiran || '-';
    $('#sr-perihal').value = s.perihal || '';
    $('#sr-kepada').value = s.kepada || '';
    $('#sr-isi').value = s.isi || '';
    const a = s.acara || {};
    $('#sr-acara-tgl').value = a.tanggal || '';
    $('#sr-acara-waktu').value = a.waktu || '';
    $('#sr-acara-tempat').value = a.tempat || '';
    $('#sr-acara-acara').value = a.acara || '';
    $('#sr-penutup').value = s.penutup || '';
    $('#sr-ttd-nama').value = s.ttd_nama || '';
    $('#sr-ttd-jabatan').value = s.ttd_jabatan || '';
    const adaMt = Boolean(s.mengetahui_nama || s.mengetahui_jabatan);
    $('#sr-mengetahui-on').checked = adaMt;
    $('#sr-mengetahui').hidden = !adaMt;
    $('#sr-mt-nama').value = s.mengetahui_nama || atur.mengetahui_nama;
    $('#sr-mt-jabatan').value = s.mengetahui_jabatan || atur.mengetahui_jabatan;
    $('#sr-tembusan').value = s.tembusan || '';
    $('#surat-title').textContent = salin ? 'Buat surat (salinan)' : `Edit surat ${s.nomor}`;
    terapkanBentuk();
    if (salin) nomorBerikut(); else { nomorOtomatis = false; pratinjau(); }
    $('#f-surat').scrollIntoView({ behavior: 'smooth' });
  }

  function cetak(data) {
    const belum = (data.isi + data.penutup + data.perihal + data.kepada).match(/\[[^\]]{1,80}\]/);
    if (belum && !confirm(`Masih ada bagian yang belum diisi, mis. ${belum[0]}. Tetap cetak?`)) return;
    const w = window.open('', '_blank');
    if (!w) { toast('Jendela cetak diblokir browser. Izinkan pop-up untuk halaman admin ini.', true); return; }
    w.document.open();
    w.document.write(suratHTML(data, kopSurat(), { cetak: true }));
    w.document.close();
  }

  function gambarArsip() {
    const q = $('#sr-cari').value.trim().toLowerCase();
    const isi = arsip.filter(s => !q || [s.nomor, s.perihal, s.kepada, (JENIS[s.jenis] || {}).nama].join(' ').toLowerCase().includes(q));
    $('#l-surat').innerHTML = !siapDb ? '<p class="empty">Arsip belum tersedia (lihat pesan di atas).</p>'
      : isi.length ? isi.map(s => `
        <div class="item">
          <div class="meta"><b>${esc(s.perihal || (JENIS[s.jenis] || JENIS.umum).nama)}</b>
            <small>${esc([s.nomor, tanggalID(s.tanggal), (JENIS[s.jenis] || JENIS.umum).nama].filter(Boolean).join(' · '))}</small></div>
          <div class="acts">
            <button class="btn alt small" data-aksi="cetak" data-id="${s.id}">Cetak</button>
            <button class="btn alt small" data-aksi="edit" data-id="${s.id}">Edit</button>
            <button class="btn alt small" data-aksi="salin" data-id="${s.id}">Duplikat</button>
            <button class="btn danger small" data-aksi="hapus" data-id="${s.id}">Hapus</button>
          </div>
        </div>`).join('') : `<p class="empty">${q ? 'Tidak ada surat yang cocok.' : 'Belum ada surat di arsip.'}</p>`;
  }

  async function muatArsip() {
    const { data, error } = await getSb().from('surat').select('*').order('tanggal', { ascending: false }).order('nomor_urut', { ascending: false }).limit(200);
    siapDb = !error;
    $('#sr-err').textContent = siapDb ? '' :
      'Tabel surat belum ada di database. Jalankan ulang seluruh isi supabase/schema.sql di Supabase (SQL Editor), lalu muat ulang halaman ini. Sementara itu surat tetap bisa dibuat dan dicetak, tetapi belum bisa disimpan ke arsip.';
    arsip = data || [];
    gambarArsip();
  }

  // ---------- peristiwa ----------
  $('#f-surat').addEventListener('input', e => {
    if (e.target.id === 'sr-nomor') nomorOtomatis = false;
    pratinjau();
  });
  $('#sr-jenis').addEventListener('change', () => {
    const baru = $('#sr-jenis').value;
    const lama = JENIS[jenisSebelum];
    const masihContoh = !$('#sr-isi').value.trim() || $('#sr-isi').value === lama.isi;
    if (masihContoh || confirm(`Ganti isi surat dengan contoh ${JENIS[baru].nama}? Isi yang sudah diketik akan diganti.`)) isiContoh(baru);
    jenisSebelum = baru;
    terapkanBentuk();
    if (nomorOtomatis) nomorBerikut(); else pratinjau();
  });
  $('#sr-tanggal').addEventListener('change', () => { if (nomorOtomatis) nomorBerikut(); });
  $('#sr-nomor-auto').addEventListener('click', nomorBerikut);
  $('#sr-mengetahui-on').addEventListener('change', e => { $('#sr-mengetahui').hidden = !e.target.checked; pratinjau(); });
  $('#sr-baru').addEventListener('click', () => resetSurat($('#sr-jenis').value));
  $('#sr-cetak').addEventListener('click', () => cetak(nilai()));
  $('#sr-cari').addEventListener('input', gambarArsip);

  $('#f-surat').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('#f-surat button[type=submit]'), async () => {
      if (!siapDb) throw new Error('Tabel surat belum ada. Jalankan ulang supabase/schema.sql di Supabase.');
      const d = nilai();
      if (!d.nomor) throw new Error('Nomor surat belum diisi.');
      const urut = parseInt(d.nomor, 10);
      const row = { ...d, nomor_urut: Number.isFinite(urut) ? urut : null, diubah: new Date().toISOString() };
      const sb = getSb();
      const id = $('#sr-id').value;
      if (!id && arsip.some(s => s.nomor === d.nomor) && !confirm(`Nomor ${d.nomor} sudah dipakai surat lain. Tetap simpan?`)) return;
      if (id) { const { error } = await sb.from('surat').update(row).eq('id', id); if (error) throw new Error(error.message); }
      else {
        const { data, error } = await sb.from('surat').insert(row).select('id').single();
        if (error) throw new Error(error.message);
        $('#sr-id').value = data.id;
        $('#surat-title').textContent = `Edit surat ${d.nomor}`;
      }
      nomorOtomatis = false;
      toast(id ? 'Surat diperbarui' : 'Surat disimpan ke arsip');
      await muatArsip();
    });
  });

  $('#l-surat').addEventListener('click', async e => {
    const t = e.target.closest('button[data-aksi]');
    if (!t) return;
    const s = arsip.find(x => x.id === t.dataset.id);
    if (!s) return;
    if (t.dataset.aksi === 'cetak') cetak(s);
    if (t.dataset.aksi === 'edit') isiForm(s);
    if (t.dataset.aksi === 'salin') isiForm(s, { salin: true });
    if (t.dataset.aksi === 'hapus' && confirm(`Hapus surat ${s.nomor} dari arsip?`)) {
      await busy(t, async () => {
        const { error } = await getSb().from('surat').delete().eq('id', s.id);
        if (error) throw new Error(error.message);
        if ($('#sr-id').value === s.id) resetSurat();
        toast('Surat dihapus dari arsip');
        await muatArsip();
      });
    }
  });

  // Pengaturan bawaan (kode instansi untuk nomor, kota, penanda tangan) — disimpan di pengaturan 'surat'
  $('#sr-atur-simpan').addEventListener('click', e => {
    busy(e.target, async () => {
      atur = {
        kode: $('#sa-kode').value.trim() || BAWAAN.kode,
        tempat: $('#sa-tempat').value.trim() || BAWAAN.tempat,
        ttd_nama: $('#sa-ttd-nama').value.trim(), ttd_jabatan: $('#sa-ttd-jabatan').value.trim(),
        mengetahui_nama: $('#sa-mt-nama').value.trim(), mengetahui_jabatan: $('#sa-mt-jabatan').value.trim(),
        website: $('#sa-website').value.trim().replace(/^https?:\/\//i, '').replace(/\/$/, ''),
      };
      const { error } = await getSb().from('pengaturan').upsert([{ kunci: 'surat', nilai: atur, diperbarui: new Date().toISOString() }]);
      if (error) throw new Error(error.message);
      toast('Pengaturan surat disimpan');
      if (!$('#sr-id').value) resetSurat($('#sr-jenis').value); else pratinjau();
    });
  });

  return {
    async muat() {
      const sb = getSb();
      const { data } = await sb.from('pengaturan').select('kunci,nilai').in('kunci', ['surat', 'kontak']);
      const cfg = Object.fromEntries((data || []).map(r => [r.kunci, r.nilai || {}]));
      atur = { ...BAWAAN, ...(cfg.surat || {}) };
      const k = cfg.kontak || {};
      const alamat = k.alamat ? (/bekasi/i.test(k.alamat) ? k.alamat : `${k.alamat}, Kab. Bekasi`) : '';
      kop = { ...kop, alamat: alamat ? `Alamat: ${alamat}` : '', kontak: [k.wa ? `WhatsApp ${waLocal(k.wa)}` : '', k.email ? `Email ${k.email}` : ''].filter(Boolean).join(' · ') };
      try {
        const blob = await (await fetch(kop.logo)).blob();
        kop.logo = await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = gagal; r.readAsDataURL(blob); });
      } catch { /* tetap pakai alamat logo biasa */ }
      $('#sa-kode').value = atur.kode; $('#sa-tempat').value = atur.tempat; $('#sa-website').value = atur.website || '';
      $('#sa-ttd-nama').value = atur.ttd_nama; $('#sa-ttd-jabatan').value = atur.ttd_jabatan;
      $('#sa-mt-nama').value = atur.mengetahui_nama; $('#sa-mt-jabatan').value = atur.mengetahui_jabatan;
      await muatArsip();
      resetSurat('undangan');
    },
  };
}
