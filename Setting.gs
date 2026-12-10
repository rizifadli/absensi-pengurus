/***** MODULE: Setting.gs *****/
function getSettings_(u) {
  requireRole_(u, 'PIMPINAN');
  return {
    namaPondok: setting_('NAMA_PONDOK'),
    latitude: setting_('LATITUDE_PONDOK'),
    longitude: setting_('LONGITUDE_PONDOK'),
    radius: setting_('RADIUS_GPS'),
    maxAccuracy: setting_('MAX_AKURASI_GPS'),
    refreshInterval: setting_('REFRESH_INTERVAL')
  };
}

function saveSettings_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const lat = String(p.latitude ?? ''), lng = String(p.longitude ?? '');
  if (lat && (!Number.isFinite(Number(lat)) || Math.abs(Number(lat)) > 90)) {
    throw new Error('Latitude tidak valid.');
  }
  if (lng && (!Number.isFinite(Number(lng)) || Math.abs(Number(lng)) > 180)) {
    throw new Error('Longitude tidak valid.');
  }
  const radius = Number(p.radius), accuracy = Number(p.maxAccuracy);
  if (!(Number.isFinite(radius) && radius >= 0 && radius <= 2000) || !(accuracy >= 5 && accuracy <= 500)) {
    throw new Error('Radius harus 0–2000 meter dan akurasi GPS 5–500 meter.');
  }
  setSetting_('NAMA_PONDOK', String(p.namaPondok || APP.NAME), 'Nama pondok');
  setSetting_('LATITUDE_PONDOK', lat, 'Latitude lokasi pondok');
  setSetting_('LONGITUDE_PONDOK', lng, 'Longitude lokasi pondok');
  setSetting_('RADIUS_GPS', radius, 'Radius absensi dalam meter');
  setSetting_('MAX_AKURASI_GPS', accuracy, 'Akurasi GPS maksimum dalam meter');
  log_(u.UserID, 'UBAH_PENGATURAN_LOKASI', 'Pengaturan lokasi diperbarui');
  return true;
}

function reportCsv_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const data = attendanceHistory_(u, p);
  const headers = ['Tanggal', 'Nama Ustadz', 'Jadwal', 'Kelas', 'Jumlah Murid Hadir', 'Jam Masuk', 'Status Masuk', 'Jam Pulang', 'Status Pulang'];
  const lines = [
    headers,
    ...data.map(a => [
      a.Tanggal,
      a.namaUstadz,
      a.namaJadwal,
      a.Kelas || '',
      a.JumlahMuridHadir ?? '',
      a.JamMasuk ? Utilities.formatDate(new Date(a.JamMasuk), APP.TZ, 'HH:mm:ss') : '',
      a.StatusMasuk,
      a.JamPulang ? Utilities.formatDate(new Date(a.JamPulang), APP.TZ, 'HH:mm:ss') : '',
      a.StatusPulang
    ])
  ];
  return lines.map(row => row.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
}
