/***** MODULE: Database.gs *****/
var REQUEST_ROWS_ = Object.create(null);
var REQUEST_DB_ = null;
var REQUEST_INDEX_ = Object.create(null);

const SCRIPT_CACHEABLE_TABLES_ = new Set(['Users', 'Jadwal', 'Pengaturan']);
const CACHE_VER_PREFIX_ = 'TBL_VER_';
const CACHE_DATA_PREFIX_ = 'TBL_DATA_';

function resetRequestCache_() {
  REQUEST_ROWS_ = Object.create(null);
  REQUEST_DB_ = null;
  REQUEST_INDEX_ = Object.create(null);
}

function db_() {
  if (REQUEST_DB_) return REQUEST_DB_;
  const id = PropertiesService.getScriptProperties().getProperty('DB_ID');
  if (!id) throw new Error('Database belum disiapkan. Jalankan setupDatabase() terlebih dahulu.');
  REQUEST_DB_ = SpreadsheetApp.openById(id);
  return REQUEST_DB_;
}

function tableCacheVersion_(name) {
  try {
    const cache = CacheService.getScriptCache();
    const v = cache.get(CACHE_VER_PREFIX_ + name);
    if (v) return v;
    const init = String(Date.now());
    cache.put(CACHE_VER_PREFIX_ + name, init, 21600);
    return init;
  } catch (e) {
    return '0';
  }
}

function bumpTableCacheVersion_(name) {
  try {
    CacheService.getScriptCache().put(CACHE_VER_PREFIX_ + name, String(Date.now()), 21600);
  } catch (e) {}
}

function rows_(name) {
  if (Object.prototype.hasOwnProperty.call(REQUEST_ROWS_, name)) {
    return REQUEST_ROWS_[name];
  }

  // Cek CacheService lintas-request untuk tabel referensi yang jarang berubah
  if (SCRIPT_CACHEABLE_TABLES_.has(name)) {
    try {
      const ver = tableCacheVersion_(name);
      const raw = CacheService.getScriptCache().get(CACHE_DATA_PREFIX_ + name + '_' + ver);
      if (raw) {
        const parsed = JSON.parse(raw);
        REQUEST_ROWS_[name] = parsed;
        return parsed;
      }
    } catch (e) {}
  }

  const sh = db_().getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' tidak ditemukan.');
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    REQUEST_ROWS_[name] = [];
    return REQUEST_ROWS_[name];
  }

  const v = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const h = v[0].map(String);
  const result = [];
  for (let rIdx = 1; rIdx < v.length; rIdx++) {
    const r = v[rIdx];
    let hasValue = false;
    for (let c = 0; c < r.length; c++) {
      if (r[c] !== '' && r[c] !== null) { hasValue = true; break; }
    }
    if (!hasValue) continue;
    const o = {};
    for (let i = 0; i < h.length; i++) {
      const val = r[i];
      o[h[i]] = val instanceof Date
        ? Utilities.formatDate(val, APP.TZ, "yyyy-MM-dd'T'HH:mm:ss")
        : val;
    }
    result.push(o);
  }

  REQUEST_ROWS_[name] = result;

  if (SCRIPT_CACHEABLE_TABLES_.has(name)) {
    try {
      const serialized = JSON.stringify(result);
      if (serialized.length < 95000) {
        const ver = tableCacheVersion_(name);
        CacheService.getScriptCache().put(
          CACHE_DATA_PREFIX_ + name + '_' + ver,
          serialized,
          APP.CACHE_TTL.REF
        );
      }
    } catch (e) {}
  }

  return result;
}

function indexBy_(name, field, normalizeFn) {
  const key = name + ':' + field + ':' + (normalizeFn ? 'norm' : 'raw');
  if (REQUEST_INDEX_[key]) return REQUEST_INDEX_[key];
  const map = new Map();
  const list = rows_(name);
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const rawVal = item[field];
    if (rawVal === undefined || rawVal === null || rawVal === '') continue;
    const k = normalizeFn ? normalizeFn(rawVal) : String(rawVal);
    if (!map.has(k)) map.set(k, item);
  }
  REQUEST_INDEX_[key] = map;
  return map;
}

function invalidateRows_(name) {
  delete REQUEST_ROWS_[name];
  Object.keys(REQUEST_INDEX_).forEach(k => {
    if (k.startsWith(name + ':')) delete REQUEST_INDEX_[k];
  });
  if (SCRIPT_CACHEABLE_TABLES_.has(name)) {
    bumpTableCacheVersion_(name);
  }
}

function append_(name, obj) {
  const sh = db_().getSheetByName(name);
  if (!sh || !TABLES[name]) throw new Error('Tabel ' + name + ' tidak tersedia.');
  const lastCol = sh.getLastColumn();
  if (!lastCol) throw new Error('Header tabel ' + name + ' belum tersedia. Jalankan migrasi database.');
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const row = headers.map(k => Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : '');
  sh.getRange(sh.getLastRow() + 1, 1, 1, headers.length).setValues([row]);
  invalidateRows_(name);
}

function updateById_(name, idField, id, obj) {
  const sh = db_().getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' tidak ditemukan.');
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return false;
  const v = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const h = v[0];
  const c = h.indexOf(idField);
  if (c < 0) return false;
  const target = String(id);
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][c]) === target) {
      const row = v[i].slice();
      h.forEach((k, j) => {
        if (Object.prototype.hasOwnProperty.call(obj, k)) row[j] = obj[k];
      });
      sh.getRange(i + 1, 1, 1, h.length).setValues([row]);
      invalidateRows_(name);
      return true;
    }
  }
  return false;
}

function setting_(key) {
  const map = indexBy_('Pengaturan', 'Key');
  const x = map.get(String(key));
  return x ? String(x.Value) : String(APP.DEFAULTS[key] || '');
}

function setSetting_(key, value, desc) {
  const sh = db_().getSheetByName('Pengaturan');
  const last = sh.getLastRow();
  if (last > 1) {
    const v = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < v.length; i++) {
      if (String(v[i][0]) === key) {
        sh.getRange(i + 2, 2, 1, 2).setValues([[value, desc || '']]);
        invalidateRows_('Pengaturan');
        return;
      }
    }
  }
  append_('Pengaturan', { Key: key, Value: value, Keterangan: desc || '' });
}

function now_() { return new Date(); }
function dateKey_(d) { return Utilities.formatDate(d, APP.TZ, 'yyyy-MM-dd'); }
function dateOnly_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, APP.TZ, 'yyyy-MM-dd');
  const s = String(value == null ? '' : value).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}
function id_() { return Utilities.getUuid(); }

function log_(userId, action, detail) {
  try {
    append_('LogAktivitas', {
      LogID: id_(),
      UserID: userId || '',
      Aktivitas: action,
      Detail: String(detail || ''),
      Waktu: now_(),
      IPAddress: ''
    });
  } catch (e) {
    console.error(e);
  }
}

function withLock_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(20000);
  try {
    return fn();
  } finally {
    l.releaseLock();
  }
}
