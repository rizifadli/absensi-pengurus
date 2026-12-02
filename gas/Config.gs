const APP = {
  NAME: 'Sistem Absensi Ustadz Al-Uzlah',
  TZ: 'Asia/Jakarta',
  SESSION_HOURS: 12,
  MAX_PHOTO_BYTES: 2 * 1024 * 1024,
  DEFAULTS: {
    NAMA_PONDOK: 'Pondok Pesantren Al-Uzlah',
    LATITUDE_PONDOK: '',
    LONGITUDE_PONDOK: '',
    RADIUS_GPS: '100',
    MAX_AKURASI_GPS: '100',
    REFRESH_INTERVAL: '15000',
    FOLDER_FOTO_ID: ''
  }
};
const TABLES = {
  Users: ['UserID','Nama','Username','PasswordHash','PasswordSalt','Role','NoHP','Status','CreatedAt','UpdatedAt'],
  Jadwal: ['JadwalID','NamaJadwal','JamMulai','JamSelesai','BatasTerlambatMenit','HariAktif','Status','CreatedAt','UpdatedAt'],
  JadwalPetugas: ['PenugasanID','JadwalID','UserID','TanggalMulai','TanggalSelesai','Status','DibuatOleh','CreatedAt'],
  Absensi: ['AbsensiID','UserID','JadwalID','Tanggal','JamMasuk','FotoMasuk','LatitudeMasuk','LongitudeMasuk','AkurasiGPSMasuk','StatusMasuk','JamPulang','LatitudePulang','LongitudePulang','AkurasiGPSPulang','StatusPulang','JarakDariPondokMasuk','JarakDariPondokPulang','CreatedAt','UpdatedAt'],
  Pengaturan: ['Key','Value','Keterangan'],
  HariLibur: ['LiburID','Tanggal','Keterangan','Status','DibuatOleh'],
  LogAktivitas: ['LogID','UserID','Aktivitas','Detail','Waktu','IPAddress'],
  Sessions: ['SessionID','UserID','TokenHash','CreatedAt','ExpiresAt','Status']
};
