// Worker kecil di depan situs statis.
// Tujuan: saat tautan berita (/berita?id=…) dibagikan ke WhatsApp, Facebook, X, Telegram,
// pratinjau tautan menampilkan judul, kutipan (ringkasan), dan foto berita tersebut.
// Aplikasi-aplikasi itu tidak menjalankan JavaScript, jadi tag Open Graph harus sudah ada
// di HTML yang dikirim server. Worker ini mengisi tag tersebut dari tabel `berita` di Supabase.
// Halaman lain dilayani langsung sebagai file statis (Worker tidak dijalankan untuknya).

const SITUS = 'https://bahteranusantara.web.id';
const SUPABASE_URL = 'https://smcjugwrslnypltloxgx.supabase.co';
// Kunci publik (sama dengan js/config.js); hanya bisa membaca berita yang sudah terbit (RLS)
const SUPABASE_KEY = 'sb_publishable_8yDrzP89RuGFgb41eLitKg_goAu9GqX';
const NAMA = 'BUM Desa Bahtera Nusantara';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const id = (url.searchParams.get('id') || '').trim();
    const halamanBerita = url.pathname === '/berita' || url.pathname === '/berita/';
    const aset = await env.ASSETS.fetch(request);
    if (!halamanBerita || !UUID.test(id) || request.method !== 'GET' || aset.status !== 200) return aset;
    if (!(aset.headers.get('content-type') || '').includes('text/html')) return aset;

    let b = null;
    try { b = await ambilBerita(id); } catch { /* Supabase tidak terjangkau: kirim halaman apa adanya */ }
    if (!b) return aset;

    const judul = bersih(b.judul);
    const kutipan = potong(bersih(b.ringkasan) || bersih(String(b.isi || '').split(/\n\s*\n/)[0]), 200);
    const foto = /^https:\/\//i.test(b.foto_url || '') ? b.foto_url : '';
    const alamat = `${SITUS}/berita?id=${encodeURIComponent(b.id)}`;
    const terbit = b.tanggal ? `${b.tanggal}T${String(b.jam || '00:00').slice(0, 5)}:00+07:00` : '';

    // setAttribute hanya meng-escape tanda kutip, jadi & < > di-escape di sini
    const isi = (konten) => ({ element(el) { el.setAttribute('content', escIsi(konten)); } });
    const hapus = { element(el) { el.remove(); } };

    let rw = new HTMLRewriter()
      .on('title', { element(el) { el.setInnerContent(`${judul} – ${NAMA}`); } })
      .on('meta[name="description"]', isi(kutipan))
      .on('meta[property="og:type"]', isi('article'))
      .on('meta[property="og:title"]', isi(judul))
      .on('meta[property="og:description"]', isi(kutipan))
      .on('meta[property="og:url"]', isi(alamat))
      .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', escIsi(alamat)); } })
      .on('head', {
        element(el) {
          const tambahan = [
            ['name', 'twitter:title', judul],
            ['name', 'twitter:description', kutipan],
            foto && ['name', 'twitter:image', foto],
            terbit && ['property', 'article:published_time', terbit],
            b.kategori && ['property', 'article:section', bersih(b.kategori)],
          ].filter(Boolean).map(([a, k, v]) => `<meta ${a}="${k}" content="${attr(v)}">`).join('\n');
          el.append(tambahan + '\n', { html: true });
        },
      });
    if (foto) {
      // Ukuran foto berita tidak diketahui, jadi lebar/tinggi bawaan (gambar 1200×630) dibuang
      rw = rw
        .on('meta[property="og:image"]', isi(foto))
        .on('meta[property="og:image:width"]', hapus)
        .on('meta[property="og:image:height"]', hapus)
        .on('meta[property="og:image:alt"]', isi(bersih(b.foto_keterangan) || judul));
    }

    const res = rw.transform(aset);
    const h = new Headers(res.headers);
    h.set('cache-control', 'public, max-age=0, must-revalidate');
    h.delete('etag');
    return new Response(res.body, { status: res.status, headers: h });
  },
};

async function ambilBerita(id) {
  const q = `${SUPABASE_URL}/rest/v1/berita?id=eq.${id}&terbit=eq.true&select=*&limit=1`;
  const r = await fetch(q, {
    headers: { apikey: SUPABASE_KEY, accept: 'application/json' },
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!r.ok) return null;
  const data = await r.json();
  return Array.isArray(data) && data[0] && data[0].judul ? data[0] : null;
}

const bersih = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const potong = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > n * 0.6 ? s.lastIndexOf(' ', n - 1) : n - 1).replace(/[\s,.;:–-]+$/, '') + '…');
const escIsi = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
