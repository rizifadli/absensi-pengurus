// Cache ringan di memori instance serverless untuk mengurangi round-trip ke GAS
const MEM_CACHE = new Map();
const MAX_CACHE_ITEMS = 300;
const EDGE_CACHE_TTL = {
  branding: 300000,   // 5 menit
  me: 20000,          // 20 detik
  listUsers: 15000,   // 15 detik
  listSchedules: 15000,
  getSettings: 20000
};
const MUTATION_ACTIONS = new Set([
  'login', 'logout', 'changePassword', 'changeUsername',
  'createUser', 'editUser', 'resetUserPassword',
  'saveSchedule', 'assignStaff', 'removeAssignment',
  'attendanceIn', 'attendanceOut', 'attendanceStatus',
  'saveSettings', 'saveLogo'
]);

function pruneCache() {
  if (MEM_CACHE.size <= MAX_CACHE_ITEMS) return;
  const now = Date.now();
  for (const [k, v] of MEM_CACHE.entries()) {
    if (v.expiresAt <= now) MEM_CACHE.delete(k);
  }
  while (MEM_CACHE.size > MAX_CACHE_ITEMS) {
    const first = MEM_CACHE.keys().next().value;
    MEM_CACHE.delete(first);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method tidak diizinkan.' });
  }
  const gasUrl = process.env.GAS_WEB_APP_URL;
  const secret = process.env.PROXY_SECRET;
  if (!gasUrl || !secret) {
    return res.status(500).json({ ok: false, message: 'Konfigurasi server belum lengkap.' });
  }

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 27000);

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Format permintaan tidak valid.');
    }

    const action = String(payload.action || '');
    const ttl = EDGE_CACHE_TTL[action] || 0;
    const cacheKey = ttl > 0
      ? action + ':' + (action === 'branding' ? 'public' : String(payload.token || ''))
      : '';

    if (MUTATION_ACTIONS.has(action)) {
      MEM_CACHE.clear();
    } else if (cacheKey && !payload.fresh) {
      const hit = MEM_CACHE.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        res.setHeader('Server-Timing', `backend;dur=${Date.now() - started};desc="edge-cache"`);
        return res.status(200).json(hit.body);
      }
    }

    const { fresh, ...forwardPayload } = payload;
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...forwardPayload, proxySecret: secret }),
      redirect: 'follow',
      signal: controller.signal
    });

    const raw = await upstream.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('Respons backend tidak valid. Periksa URL deployment Apps Script.');
    }

    if (cacheKey && data && data.ok) {
      MEM_CACHE.set(cacheKey, { expiresAt: Date.now() + ttl, body: data });
      pruneCache();
    }

    res.setHeader('Server-Timing', `backend;dur=${Date.now() - started}`);
    return res.status(200).json(data);
  } catch (err) {
    const message = err.name === 'AbortError'
      ? 'Backend melewati batas waktu 27 detik. Periksa proses Apps Script.'
      : (err.message || 'Backend tidak dapat dihubungi.');
    return res.status(502).json({ ok: false, message });
  } finally {
    clearTimeout(timeout);
  }
}
