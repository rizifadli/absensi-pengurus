export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') return res.status(405).json({ ok:false, message:'Method tidak diizinkan.' });
  const gasUrl = process.env.GAS_WEB_APP_URL;
  const secret = process.env.PROXY_SECRET;
  if (!gasUrl || !secret) return res.status(500).json({ ok:false, message:'Konfigurasi server belum lengkap.' });
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 27000);
  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Format permintaan tidak valid.');
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, proxySecret: secret }),
      redirect: 'follow',
      signal: controller.signal
    });
    const raw = await upstream.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('Respons backend tidak valid. Periksa URL deployment Apps Script.'); }
    res.setHeader('Server-Timing', `backend;dur=${Date.now()-started}`);
    return res.status(200).json(data);
  } catch (err) {
    const message = err.name === 'AbortError' ? 'Backend melewati batas waktu 27 detik. Periksa proses Apps Script.' : (err.message || 'Backend tidak dapat dihubungi.');
    return res.status(502).json({ ok:false, message });
  } finally {
    clearTimeout(timeout);
  }
}
