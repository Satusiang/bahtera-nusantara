// Penghubung ke Supabase, dipakai halaman publik dan halaman admin.
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm';

let clientPromise = null;

export function isConfigured() {
  const c = window.BUMDES_CONFIG || {};
  return Boolean(window.__SB_MOCK || (c.supabaseUrl && c.supabaseAnonKey));
}

export function getClient() {
  if (window.__SB_MOCK) return Promise.resolve(window.__SB_MOCK); // untuk pengujian
  if (!isConfigured()) return Promise.resolve(null);
  if (!clientPromise) {
    const c = window.BUMDES_CONFIG;
    clientPromise = import(SUPABASE_JS).then(({ createClient }) =>
      createClient(c.supabaseUrl, c.supabaseAnonKey));
  }
  return clientPromise;
}

// ---------- utilitas tampilan ----------
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Hanya izinkan URL http(s) agar tidak bisa disusupi javascript:
export function safeUrl(u) {
  if (!u || typeof u !== 'string') return '';
  try {
    const url = new URL(u, location.href);
    return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
  } catch { return ''; }
}

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
export function tanggalID(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${d} ${BULAN[m - 1]} ${y}`;
}

// Nomor lokal 08xx -> 628xx untuk link WhatsApp
export function waIntl(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  return d;
}
export function waLocal(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.startsWith('62')) d = '0' + d.slice(2);
  return d.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
}

// Baca isian peta dari admin: kode sematan, link Google Maps, koordinat, atau alamat.
// Hasil: { embed: URL iframe atau '', link: URL untuk tombol "Buka di Google Maps" atau '' }
export function mapsInfo(input) {
  const raw = String(input || '').trim();
  if (!raw) return { embed: '', link: '' };
  const q = (v) => `https://www.google.com/maps?q=${encodeURIComponent(v)}&output=embed`;
  const coord = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/;

  // 1) kode sematan <iframe src="...">
  const m = raw.match(/src=["']([^"']+)["']/);
  const text = m ? m[1].replace(/&amp;/g, '&') : raw;

  let u = null;
  try { u = new URL(text); } catch { /* bukan URL */ }

  if (!u) {
    // 2) koordinat "-6.2006, 107.2002" atau alamat biasa
    const c = text.match(coord);
    const target = c ? `${c[1]},${c[2]}` : text;
    return { embed: q(target), link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(target)}` };
  }
  if (u.protocol !== 'https:') return { embed: '', link: '' };
  const host = u.hostname;
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(host);

  // 3) sudah berupa URL sematan
  if (isGoogle && (u.pathname.startsWith('/maps/embed') || u.searchParams.get('output') === 'embed')) {
    return { embed: u.href, link: '' };
  }
  // 4) link Google Maps biasa: ambil koordinat / kata kunci
  if (isGoogle && u.pathname.startsWith('/maps')) {
    const d = u.href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);        // titik tempat yang dipilih
    const at = u.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);       // tengah layar peta
    const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
    const qq = u.searchParams.get('q') || u.searchParams.get('query');
    let target = '';
    if (d) target = `${d[1]},${d[2]}`;
    else if (qq) target = qq;
    else if (place) target = decodeURIComponent(place[1].replace(/\+/g, ' '));
    else if (at) target = `${at[1]},${at[2]}`;
    return { embed: target ? q(target) : '', link: u.href };
  }
  // 5) link pendek (maps.app.goo.gl / goo.gl/maps): tidak bisa disematkan, tampilkan tombol saja
  if (host === 'maps.app.goo.gl' || (host === 'goo.gl' && u.pathname.startsWith('/maps'))) {
    return { embed: '', link: u.href };
  }
  return { embed: '', link: '' };
}

export function ringkas(teks, n = 140) {
  const t = String(teks || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t;
}

// ---------- ikon unit usaha ----------
const S = (stroke, body) => `<svg viewBox="0 0 64 64" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const IKON = {
  padi:   { bg: 'linear-gradient(135deg,#e5f7e9,#c4ecce)', svg: S('#2a8a4f', '<path d="M32 58V20"/><path d="M32 30c-8-2-12-8-12-14 7 0 12 5 12 14z"/><path d="M32 30c8-2 12-8 12-14-7 0-12 5-12 14z"/><path d="M32 44c-8-2-12-8-12-14 7 0 12 5 12 14z"/><path d="M32 44c8-2 12-8 12-14-7 0-12 5-12 14z"/><path d="M32 20V6"/>') },
  ayam:   { bg: 'linear-gradient(135deg,#fff3dc,#ffe2b0)', svg: S('#b5720a', '<ellipse cx="32" cy="38" rx="14" ry="18"/><path d="M24 30c3-2 6-2 8 0"/>') },
  ikan:   { bg: 'linear-gradient(135deg,#dff4f7,#bde6ee)', svg: S('#0e7fa6', '<path d="M8 32c8-10 22-12 34-4l12-8v24l-12-8C30 44 16 42 8 32z"/><circle cx="18" cy="30" r="1.5" fill="#0e7fa6"/>') },
  sayur:  { bg: 'linear-gradient(135deg,#eaf7df,#cdeab4)', svg: S('#4d8a1f', '<path d="M32 56c-12 0-18-10-18-20 8 0 18 6 18 20z"/><path d="M32 56c12 0 18-10 18-20-8 0-18 6-18 20z"/><path d="M32 56V22"/><path d="M32 22c-4-6-4-12 0-16 4 4 4 10 0 16z"/>') },
  ternak: { bg: 'linear-gradient(135deg,#f6ece2,#e8d3bd)', svg: S('#8a5a2b', '<path d="M14 26c0-6 4-10 10-10h16c6 0 10 4 10 10v8c0 8-6 14-14 14h-8c-8 0-14-6-14-14z"/><path d="M14 22l-6-6M50 22l6-6"/><circle cx="26" cy="30" r="1.5" fill="#8a5a2b"/><circle cx="38" cy="30" r="1.5" fill="#8a5a2b"/><path d="M26 40h12"/>') },
  toko:   { bg: 'linear-gradient(135deg,#efe9fb,#d9cdf3)', svg: S('#5b3fa6', '<path d="M10 24l4-12h36l4 12"/><path d="M10 24h44v4a6 6 0 0 1-11 3 6 6 0 0 1-11 0 6 6 0 0 1-11 0 6 6 0 0 1-11-3z"/><path d="M14 32v22h36V32"/><path d="M26 54V40h12v14"/>') },
  umum:   { bg: 'linear-gradient(135deg,#e3f1fb,#cfe6f5)', svg: S('#0c2a4d', '<circle cx="32" cy="32" r="20"/><path d="M12 32h40M32 12c6 6 8 13 8 20s-2 14-8 20c-6-6-8-13-8-20s2-14 8-20z"/>') },
};
export const STATUS_KELAS = { berjalan: 's-run', rintisan: 's-pilot', rencana: 's-plan' };

export function slug(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60) || 'unit';
}

// ---------- media sosial ----------
const ikon = body => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ikonIsi = d => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="${d}"/></svg>`;
// nama, pola domain, cara membentuk link dari nama akun, ikon
export const SOSMED = {
  instagram: { nama: 'Instagram', host: /(^|\.)instagram\.com$/i, dari: h => `https://www.instagram.com/${h}/`,
    svg: ikon('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>') },
  facebook: { nama: 'Facebook', host: /(^|\.)(facebook|fb)\.com$/i, dari: h => `https://www.facebook.com/${h}`,
    svg: ikonIsi('M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8z') },
  tiktok: { nama: 'TikTok', host: /(^|\.)tiktok\.com$/i, dari: h => `https://www.tiktok.com/@${h}`,
    svg: ikonIsi('M16.6 3c.4 2.3 1.8 3.8 4.1 4.1v3.1c-1.5.1-2.9-.4-4.1-1.2v6.4A6.2 6.2 0 1 1 10.4 9.3v3.2a3 3 0 1 0 3 3V3h3.2z') },
  youtube: { nama: 'YouTube', host: /(^|\.)(youtube\.com|youtu\.be)$/i, dari: h => `https://www.youtube.com/@${h}`,
    svg: ikon('<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5l5 2.5-5 2.5z" fill="currentColor" stroke="none"/>') },
  x: { nama: 'X (Twitter)', host: /(^|\.)(x|twitter)\.com$/i, dari: h => `https://x.com/${h}`,
    svg: ikonIsi('M17.7 3H21l-7.2 8.2L22 21h-6.6l-5.2-6.4L4.3 21H1l7.7-8.8L1 3h6.8l4.7 5.8L17.7 3zm-1.2 16h1.8L7.6 4.9H5.7L16.5 19z') },
  linkedin: { nama: 'LinkedIn', host: /(^|\.)linkedin\.com$/i, dari: h => `https://www.linkedin.com/company/${h}`,
    svg: ikon('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>') },
  whatsapp: { nama: 'Saluran WhatsApp', host: /(^|\.)(whatsapp\.com|wa\.me)$/i, dari: null,
    svg: ikon('<path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z"/>') },
  lainnya: { nama: 'Tautan lain', host: null, dari: null,
    svg: ikon('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>') },
};

// Tebak platform dari link (untuk data lama / isian bebas)
export function platformDari(url) {
  try {
    const host = new URL(url).hostname;
    return Object.keys(SOSMED).find(k => SOSMED[k].host && SOSMED[k].host.test(host)) || 'lainnya';
  } catch { return 'lainnya'; }
}

// Isian admin -> link lengkap: terima link penuh, domain tanpa https, atau nama akun (@akun)
export function linkSosmed(platform, isian) {
  const t = String(isian || '').trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return safeUrl(t);
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(t)) return safeUrl('https://' + t);
  const akun = t.replace(/^@/, '').replace(/\/+$/, '');
  const p = SOSMED[platform];
  return p?.dari && /^[\w.\-]+$/.test(akun) ? p.dari(akun) : '';
}

// Nama yang ditampilkan: @akun bila bisa dibaca dari link, selain itu nama domain
export function labelSosmed(url) {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean);
    const platform = platformDari(url);
    if (['instagram', 'tiktok', 'x', 'youtube', 'facebook'].includes(platform) && seg.length) {
      const akun = (seg[0] === 'company' || seg[0] === 'channel' ? seg[1] : seg[0]) || '';
      if (akun && !['p', 'reel', 'watch', 'profile.php'].includes(akun)) return '@' + akun.replace(/^@/, '');
    }
    return u.hostname.replace(/^www\./, '');
  } catch { return ''; }
}
