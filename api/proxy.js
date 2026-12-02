export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok:false, message:'Method tidak diizinkan.' });
  const gasUrl = process.env.GAS_WEB_APP_URL;
  const secret = process.env.PROXY_SECRET;
  if (!gasUrl || !secret) return res.status(500).json({ ok:false, message:'Konfigurasi server belum lengkap.' });
  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, proxySecret: secret }),
      redirect: 'follow'
    });
    const raw = await upstream.text();
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error('Respons backend tidak valid. Pastikan URL deployment Apps Script benar dan dapat diakses.'); }
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({ ok:false, message: err.message || 'Backend tidak dapat dihubungi.' });
  }
}
