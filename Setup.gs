/***** MODULE: Setup.gs *****/
function ensureTableSchema_(name) {
  const ss = db_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const required = TABLES[name];
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, required.length).setValues([required]);
  } else {
    let lastCol = Math.max(sh.getLastColumn(), 1);
    const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(x => String(x || ''));
    required.forEach(h => {
      if (!headers.includes(h)) {
        lastCol++;
        sh.getRange(1, lastCol).setValue(h);
        headers.push(h);
      }
    });
  }
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
  return sh;
}

function migrateAbsensiFields() {
  resetRequestCache_();
  const sh = ensureTableSchema_('Absensi');
  resetRequestCache_();
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const result = 'Migrasi selesai. Kolom Kelas: ' + (headers.indexOf('Kelas') + 1) + ', JumlahMuridHadir: ' + (headers.indexOf('JumlahMuridHadir') + 1) + '. Data absensi lama tetap dipertahankan.';
  Logger.log(result);
  return result;
}

function setupDatabase() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const existing = props.getProperty('DB_ID');
  if (existing) {
    ss = SpreadsheetApp.openById(existing);
  } else {
    ss = SpreadsheetApp.create('Database Absensi Ustadz Al-Uzlah');
    props.setProperty('DB_ID', ss.getId());
  }
  resetRequestCache_();
  Object.keys(TABLES).forEach(name => ensureTableSchema_(name));
  resetRequestCache_();
  let folderId = setting_('FOLDER_FOTO_ID');
  if (!folderId) {
    const folder = DriveApp.createFolder('Foto Absensi Ustadz Al-Uzlah');
    folderId = folder.getId();
    setSetting_('FOLDER_FOTO_ID', folderId, 'Folder privat bukti selfie');
  }
  Object.keys(APP.DEFAULTS).forEach(k => {
    if (!rows_('Pengaturan').some(x => x.Key === k)) setSetting_(k, APP.DEFAULTS[k], k);
  });
  if (!rows_('Jadwal').length) {
    [
      ['Subuh', '05:00', '06:15', 15],
      ['Sore', '15:30', '17:00', 15],
      ['Magrib', '18:00', '19:00', 15],
      ['Isya', '19:30', '21:00', 15],
      ['Patroli', '22:00', '04:30', 15]
    ].forEach(x => append_('Jadwal', {
      JadwalID: id_(),
      NamaJadwal: x[0],
      JamMulai: x[1],
      JamSelesai: x[2],
      BatasTerlambatMenit: x[3],
      HariAktif: '1,2,3,4,5,6,7',
      Status: 'AKTIF',
      CreatedAt: now_(),
      UpdatedAt: now_()
    }));
  }
  resetRequestCache_();
  Logger.log('Database: ' + ss.getUrl());
  Logger.log('Folder foto ID: ' + folderId);
  return ss.getUrl();
}

function createInitialLeader() {
  const users = rows_('Users');
  if (users.some(x => x.Role === 'PIMPINAN')) throw new Error('Akun pimpinan sudah ada. Gunakan menu ubah password.');
  const username = String(PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_USERNAME') || '').trim().toLowerCase();
  const password = String(PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_PASSWORD') || '');
  if (!username || password.length < 12) {
    throw new Error('Atur Script Properties INITIAL_ADMIN_USERNAME dan INITIAL_ADMIN_PASSWORD (minimal 12 karakter) terlebih dahulu.');
  }
  const salt = id_();
  append_('Users', {
    UserID: id_(),
    Nama: 'Pimpinan Pondok',
    Username: username,
    PasswordHash: hashPassword_(password, salt),
    PasswordSalt: salt,
    Role: 'PIMPINAN',
    NoHP: '',
    Status: 'AKTIF',
    CreatedAt: now_(),
    UpdatedAt: now_()
  });
  PropertiesService.getScriptProperties().deleteProperty('INITIAL_ADMIN_PASSWORD');
  log_('SYSTEM', 'BUAT_PIMPINAN', 'Akun pimpinan awal dibuat');
  return 'Akun pimpinan berhasil dibuat. Password awal dihapus dari Script Properties.';
}

function migrateAbsensiToRequestedFormat() {
  return withLock_(() => {
    resetRequestCache_();
    const ss = db_();
    const desired = TABLES.Absensi;
    let sh = ss.getSheetByName('Absensi');
    if (!sh) throw new Error('Sheet Absensi tidak ditemukan.');
    const currentHeaders = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    const isAlreadyNew = desired.length === currentHeaders.length && desired.every((h, i) => h === currentHeaders[i]);
    let meta = ss.getSheetByName('AbsensiMeta');
    if (!meta) {
      meta = ss.insertSheet('AbsensiMeta');
      meta.getRange(1, 1, 1, TABLES.AbsensiMeta.length).setValues([TABLES.AbsensiMeta]);
    } else if (meta.getLastRow() === 0) {
      meta.getRange(1, 1, 1, TABLES.AbsensiMeta.length).setValues([TABLES.AbsensiMeta]);
    } else {
      const mh = meta.getRange(1, 1, 1, meta.getLastColumn()).getValues()[0].map(String);
      TABLES.AbsensiMeta.forEach(h => {
        if (!mh.includes(h)) {
          meta.getRange(1, meta.getLastColumn() + 1).setValue(h);
          mh.push(h);
        }
      });
    }
    if (isAlreadyNew) {
      resetRequestCache_();
      return 'Sheet Absensi sudah menggunakan format baru. Sheet AbsensiMeta tersedia.';
    }
    const values = sh.getLastRow() > 1 ? sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues() : [];
    const oldHeaders = values.length ? values[0].map(String) : [];
    const oldRows = values.slice(1).filter(r => r.some(v => v !== '' && v !== null));
    const idx = {};
    oldHeaders.forEach((h, i) => idx[h] = i);
    const get = (r, k) => idx[k] === undefined ? '' : r[idx[k]];
    const users = rows_('Users'), schedules = rows_('Jadwal');
    const stamp = Utilities.formatDate(now_(), APP.TZ, 'yyyyMMdd_HHmmss');
    const backupName = ('Arsip_Absensi_' + stamp).slice(0, 99);
    sh.setName(backupName);
    sh = ss.insertSheet('Absensi');
    sh.getRange(1, 1, 1, desired.length).setValues([desired]);
    const visibleRows = [], metaRows = [];
    oldRows.forEach(r => {
      const id = String(get(r, 'AbsensiID') || get(r, 'absensiid') || id_());
      const userId = String(get(r, 'UserID') || '');
      const jadwalId = String(get(r, 'JadwalID') || '');
      const user = users.find(x => String(x.UserID) === userId);
      const schedule = schedules.find(x => String(x.JadwalID) === jadwalId);
      const nama = String(get(r, 'Nama') || (user ? user.Nama : ''));
      const jadwal = String(get(r, 'Jadwal') || (schedule ? schedule.NamaJadwal : ''));
      const tanggal = get(r, 'TanggalMasuk') || get(r, 'Tanggal');
      const jumlah = get(r, 'JumlahMurid') !== '' ? get(r, 'JumlahMurid') : get(r, 'JumlahMuridHadir');
      visibleRows.push([id, nama, jadwal, tanggal, get(r, 'JamMasuk'), get(r, 'StatusMasuk'), get(r, 'FotoMasuk'), get(r, 'Kelas'), jumlah, get(r, 'Keterangan')]);
      metaRows.push([id, userId, jadwalId, get(r, 'LatitudeMasuk'), get(r, 'LongitudeMasuk'), get(r, 'AkurasiGPSMasuk'), get(r, 'JamPulang'), get(r, 'LatitudePulang'), get(r, 'LongitudePulang'), get(r, 'AkurasiGPSPulang'), get(r, 'StatusPulang') || 'BELUM_PULANG', get(r, 'JarakDariPondokMasuk'), get(r, 'JarakDariPondokPulang'), get(r, 'CreatedAt') || now_(), get(r, 'UpdatedAt') || now_()]);
    });
    if (visibleRows.length) sh.getRange(2, 1, visibleRows.length, desired.length).setValues(visibleRows);
    const existing = meta.getLastRow() > 1 ? meta.getRange(2, 1, meta.getLastRow() - 1, meta.getLastColumn()).getValues() : [];
    const existingIds = new Set(existing.map(r => String(r[0])));
    const addMeta = metaRows.filter(r => !existingIds.has(String(r[0])));
    if (addMeta.length) meta.getRange(meta.getLastRow() + 1, 1, addMeta.length, TABLES.AbsensiMeta.length).setValues(addMeta);
    sh.setFrozenRows(1);
    meta.setFrozenRows(1);
    meta.hideSheet();
    sh.getRange(1, 1, 1, desired.length).setFontWeight('bold');
    resetRequestCache_();
    return 'Migrasi berhasil. ' + visibleRows.length + ' catatan dipindahkan. Sheet lama disimpan sebagai ' + backupName + '. Sheet Absensi kini memiliki tepat 10 kolom.';
  });
}
