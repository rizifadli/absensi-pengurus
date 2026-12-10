/***** MODULE: Drive.gs *****/
const BRANDING_CACHE_KEY_ = 'APP_BRANDING_V1';

function savePhoto_(dataUrl, userId) {
  if (!dataUrl || typeof dataUrl !== 'string') throw new Error('Foto selfie wajib dilampirkan.');
  const m = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Format foto tidak didukung. Gunakan JPG, PNG, atau WEBP.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > APP.MAX_PHOTO_BYTES) throw new Error('Ukuran foto maksimal 2 MB.');
  const folderId = setting_('FOLDER_FOTO_ID');
  if (!folderId) throw new Error('Folder foto Drive belum diatur. Periksa FOLDER_FOTO_ID pada sheet Pengaturan.');
  const folder = DriveApp.getFolderById(folderId);
  const ext = m[1] === 'jpg' ? 'jpeg' : m[1];
  const blob = Utilities.newBlob(bytes, 'image/' + ext, 'selfie_' + userId + '_' + Date.now() + '.' + m[1]);
  const file = folder.createFile(blob);
  return file.getId();
}

function resolveAttendancePhotoFile_(attendance) {
  if (!attendance) return null;
  const raw = String(attendance.FotoMasuk || '').trim();
  if (raw && /^[A-Za-z0-9_-]{20,}$/.test(raw)) {
    try { return DriveApp.getFileById(raw); } catch (err) {}
  }
  const folderId = setting_('FOLDER_FOTO_ID');
  if (!folderId || !attendance.UserID) return null;
  DriveApp.getFolderById(folderId);
  const prefix = 'selfie_' + String(attendance.UserID) + '_';
  const safePrefix = prefix.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const target = attendance.JamMasuk ? new Date(attendance.JamMasuk).getTime() : NaN;
  let best = null, bestDiff = Number.POSITIVE_INFINITY;
  const files = DriveApp.searchFiles("'" + folderId + "' in parents and trashed = false and name contains '" + safePrefix + "'");
  while (files.hasNext()) {
    const file = files.next();
    if (!file.getName().startsWith(prefix)) continue;
    const diff = Number.isFinite(target) ? Math.abs(file.getDateCreated().getTime() - target) : 0;
    if (!best || diff < bestDiff) { best = file; bestDiff = diff; }
  }
  if (best && Number.isFinite(target) && bestDiff > 30 * 60 * 1000) return null;
  return best;
}

function photoData_(fileOrId) {
  const file = fileOrId && typeof fileOrId.getBlob === 'function'
    ? fileOrId
    : DriveApp.getFileById(String(fileOrId || ''));
  const blob = file.getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

function saveLogo_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const dataUrl = String(p.dataUrl || '');
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Logo harus berupa PNG, JPG, atau WEBP.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 1024 * 1024) throw new Error('Ukuran logo maksimal 1 MB.');
  const folderId = setting_('FOLDER_FOTO_ID');
  if (!folderId) throw new Error('Folder Drive belum diatur. Isi FOLDER_FOTO_ID pada sheet Pengaturan.');
  const folder = DriveApp.getFolderById(folderId);
  const ext = m[1] === 'jpg' ? 'jpeg' : m[1];
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/' + ext, 'logo_aluzlah_' + Date.now() + '.' + ext));
  const oldId = setting_('LOGO_FILE_ID');
  setSetting_('LOGO_FILE_ID', file.getId(), 'ID file logo aplikasi');
  try { CacheService.getScriptCache().remove(BRANDING_CACHE_KEY_); } catch (e) {}
  if (oldId && oldId !== file.getId()) {
    try { DriveApp.getFileById(oldId).setTrashed(true); } catch (err) { console.warn('Logo lama tidak dapat dihapus:', err.message); }
  }
  const encoded = photoData_(file);
  try {
    if (encoded.length < 95000) {
      CacheService.getScriptCache().put(BRANDING_CACHE_KEY_, encoded, APP.CACHE_TTL.BRANDING);
    }
  } catch (e) {}
  log_(u.UserID, 'UBAH_LOGO', 'Logo aplikasi diperbarui');
  return { ok: true, dataUrl: encoded };
}

function getBranding_() {
  try {
    const cached = CacheService.getScriptCache().get(BRANDING_CACHE_KEY_);
    if (cached !== null) return { logoDataUrl: cached };
  } catch (e) {}

  const id = setting_('LOGO_FILE_ID');
  if (!id) {
    try { CacheService.getScriptCache().put(BRANDING_CACHE_KEY_, '', APP.CACHE_TTL.BRANDING); } catch (e) {}
    return { logoDataUrl: '' };
  }
  try {
    const encoded = photoData_(DriveApp.getFileById(id));
    try {
      if (encoded.length < 95000) {
        CacheService.getScriptCache().put(BRANDING_CACHE_KEY_, encoded, APP.CACHE_TTL.BRANDING);
      }
    } catch (e) {}
    return { logoDataUrl: encoded };
  } catch (err) {
    console.warn('Logo aplikasi tidak dapat dibaca:', err.message);
    return { logoDataUrl: '' };
  }
}
