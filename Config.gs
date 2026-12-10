/***** MODULE: Config.gs *****/
const APP = {
  NAME: 'Sistem Absensi Ustadz Al-Uzlah',
  TZ: 'Asia/Jakarta',
  SESSION_HOURS: 12,
  MAX_PHOTO_BYTES: 2 * 1024 * 1024,
  CACHE_TTL: {
    SESSION: 21600,   // 6 jam (maksimal CacheService)
    REF: 300,         // 5 menit untuk Users, Jadwal, Pengaturan
    BRANDING: 3600    // 1 jam untuk logo aplikasi (jika <= 90 KB)
  },
  DEFAULTS: {
    NAMA_PONDOK: 'Pondok Pesantren Al-Uzlah',
    LATITUDE_PONDOK: '',
    LONGITUDE_PONDOK: '',
    RADIUS_GPS: '100',
    MAX_AKURASI_GPS: '100',
    REFRESH_INTERVAL: '30000',
    FOLDER_FOTO_ID: ''
  }
};

const TABLES = {
  Users: ['UserID','Nama','Username','Password','Role','NoHP','Status','CreatedAt','UpdatedAt','PasswordHash','PasswordSalt'],
  Jadwal: ['JadwalID','NamaJadwal','JamMulai','JamSelesai','BatasTerlambatMenit','HariAktif','Status','CreatedAt','UpdatedAt'],
  JadwalPetugas: ['PenugasanID','JadwalID','UserID','TanggalMulai','TanggalSelesai','Status','DibuatOleh','CreatedAt'],
  Absensi: ['absensiid','nama','jadwal','tanggal masuk','jam masuk','status masuk','foto masuk','kelas','jumlah murid','keterangan'],
  AbsensiMeta: ['AbsensiID','UserID','JadwalID','LatitudeMasuk','LongitudeMasuk','AkurasiGPSMasuk','JamPulang','LatitudePulang','LongitudePulang','AkurasiGPSPulang','StatusPulang','JarakDariPondokMasuk','JarakDariPondokPulang','CreatedAt','UpdatedAt'],
  Pengaturan: ['Key','Value','Keterangan'],
  HariLibur: ['LiburID','Tanggal','Keterangan','Status','DibuatOleh'],
  LogAktivitas: ['LogID','UserID','Aktivitas','Detail','Waktu','IPAddress'],
  Sessions: ['SessionID','UserID','TokenHash','CreatedAt','ExpiresAt','Status']
};
