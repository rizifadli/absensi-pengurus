/***** MODULE: Gps.gs *****/
function validateGps_(p) {
  const lat = Number(p.latitude), lng = Number(p.longitude), accuracy = Number(p.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(accuracy) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('Data GPS tidak valid. Aktifkan lokasi dan coba kembali.');
  }
  const rawLat = setting_('LATITUDE_PONDOK'), rawLng = setting_('LONGITUDE_PONDOK');
  if (rawLat === '' || rawLng === '') throw new Error('Koordinat pondok belum diatur oleh pimpinan.');
  const baseLat = Number(rawLat), baseLng = Number(rawLng);
  if (!Number.isFinite(baseLat) || !Number.isFinite(baseLng) || accuracy < 0) {
    throw new Error('Koordinat pondok belum diatur oleh pimpinan.');
  }
  const maxAcc = Number(setting_('MAX_AKURASI_GPS') || 100);
  if (accuracy > maxAcc) {
    throw new Error('Akurasi GPS ' + Math.round(accuracy) + ' m terlalu rendah. Coba di area terbuka.');
  }
  const r = 6371000, toRad = x => x * Math.PI / 180;
  const dLat = toRad(lat - baseLat), dLng = toRad(lng - baseLng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(baseLat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
  const distance = 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const radius = Number(setting_('RADIUS_GPS') || 100);
  if (radius > 0 && distance > radius) {
    throw new Error('Anda berada di luar area absensi (' + Math.round(distance) + ' m dari titik pondok; batas ' + radius + ' m).');
  }
  return { lat, lng, accuracy, distance };
}
