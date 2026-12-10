/***** MODULE: Absensi.gs *****/
// Abstraksi penyimpanan: sheet Absensi berisi kolom operasional yang diminta,
// sedangkan identitas internal/GPS/pulang disimpan pada sheet pendamping AbsensiMeta.
function attendanceRows_(options) {
  const opts = options || {};
  const visible = rows_('Absensi');
  const meta = rows_('AbsensiMeta');
  const metaById = new Map();
  for (let i = 0; i < meta.length; i++) {
    metaById.set(String(meta[i].AbsensiID), meta[i]);
  }

  const userByName = indexBy_('Users', 'Nama', x => String(x || ''));
  const scheduleByName = indexBy_('Jadwal', 'NamaJadwal', x => String(x || ''));
  const filterDate = opts.date ? dateOnly_(opts.date) : '';
  const filterUserId = opts.userId ? String(opts.userId) : '';

  const out = [];
  for (let i = 0; i < visible.length; i++) {
    const a = visible[i];
    if (filterDate && dateOnly_(a['tanggal masuk']) !== filterDate) continue;

    const m = metaById.get(String(a['absensiid'])) || {};
    const user = m.UserID ? null : userByName.get(String(a['nama'] || ''));
    const userId = String(m.UserID || (user ? user.UserID : ''));
    if (filterUserId && userId !== filterUserId) continue;

    const schedule = m.JadwalID ? null : scheduleByName.get(String(a['jadwal'] || ''));
    const jadwalId = String(m.JadwalID || (schedule ? schedule.JadwalID : ''));

    out.push({
      ...a,
      ...m,
      AbsensiID: a['absensiid'],
      Nama: a['nama'],
      Jadwal: a['jadwal'],
      UserID: userId,
      JadwalID: jadwalId,
      Tanggal: a['tanggal masuk'],
      JumlahMuridHadir: a['jumlah murid'],
      JamMasuk: a['jam masuk'],
      FotoMasuk: a['foto masuk'],
      StatusMasuk: a['status masuk'],
      Keterangan: a['keterangan'],
      Kelas: a['kelas']
    });
  }
  return out;
}

function appendAttendance_(record) {
  append_('Absensi', {
    'absensiid': record.AbsensiID,
    'nama': record.Nama,
    'jadwal': record.Jadwal,
    'tanggal masuk': record.Tanggal,
    'jam masuk': record.JamMasuk,
    'status masuk': record.StatusMasuk,
    'foto masuk': record.FotoMasuk,
    'kelas': record.Kelas,
    'jumlah murid': record.JumlahMuridHadir,
    'keterangan': record.Keterangan
  });
  append_('AbsensiMeta', {
    AbsensiID: record.AbsensiID,
    UserID: record.UserID,
    JadwalID: record.JadwalID,
    LatitudeMasuk: record.LatitudeMasuk || '',
    LongitudeMasuk: record.LongitudeMasuk || '',
    AkurasiGPSMasuk: record.AkurasiGPSMasuk || '',
    JamPulang: record.JamPulang || '',
    LatitudePulang: record.LatitudePulang || '',
    LongitudePulang: record.LongitudePulang || '',
    AkurasiGPSPulang: record.AkurasiGPSPulang || '',
    StatusPulang: record.StatusPulang || 'BELUM_PULANG',
    JarakDariPondokMasuk: record.JarakDariPondokMasuk || '',
    JarakDariPondokPulang: record.JarakDariPondokPulang || '',
    CreatedAt: record.CreatedAt || now_(),
    UpdatedAt: record.UpdatedAt || now_()
  });
}

function updateAttendance_(id, visiblePatch, metaPatch) {
  const map = {
    Nama: 'nama',
    Jadwal: 'jadwal',
    TanggalMasuk: 'tanggal masuk',
    JamMasuk: 'jam masuk',
    StatusMasuk: 'status masuk',
    FotoMasuk: 'foto masuk',
    Kelas: 'kelas',
    JumlahMurid: 'jumlah murid',
    Keterangan: 'keterangan'
  };
  const patch = {};
  Object.keys(visiblePatch || {}).forEach(k => patch[map[k] || k] = visiblePatch[k]);
  if (Object.keys(patch).length && !updateById_('Absensi', 'absensiid', id, patch)) {
    throw new Error('Catatan absensi tidak ditemukan.');
  }
  if (metaPatch && Object.keys(metaPatch).length && !updateById_('AbsensiMeta', 'AbsensiID', id, metaPatch)) {
    throw new Error('Metadata absensi tidak ditemukan. Jalankan migrasi format sheet Absensi.');
  }
  return true;
}

function attendanceAlreadyRecorded_(a) {
  if (!a) return false;
  const status = String(a.StatusMasuk || '').toUpperCase();
  return !!a.JamMasuk || ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT'].includes(status);
}

function findAttendanceForSession_(userId, scheduleId, date) {
  const matches = attendanceRows_({ userId: String(userId), date: dateOnly_(date) })
    .filter(a => String(a.JadwalID) === String(scheduleId));
  return matches.find(attendanceAlreadyRecorded_) || matches[0] || null;
}

function markAttendance_(u, p, kind) {
  requireRole_(u, 'USTADZ');
  // Validasi ringan di luar lock agar antrean lock sependek mungkin
  const s = indexBy_('Jadwal', 'JadwalID').get(String(p.jadwalId || ''));
  if (!s || s.Status !== 'AKTIF') throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
  const now = now_(), date = scheduleDate_(s, now);
  if (!isAssigned_(u.UserID, s.JadwalID, date)) {
    throw new Error('Akun ustadz tidak aktif atau jadwal tidak berlaku hari ini.');
  }
  const gps = validateGps_(p.gps || {});

  let kelas = '', jumlah = 0, keterangan = '';
  if (kind === 'MASUK') {
    kelas = String(p.kelas || '').trim();
    jumlah = Number(p.jumlahMuridHadir);
    if (!kelas || kelas.length > 50) throw new Error('Kelas wajib diisi (maksimal 50 karakter).');
    if (!Number.isInteger(jumlah) || jumlah < 0 || jumlah > 1000) {
      throw new Error('Jumlah murid hadir harus berupa bilangan bulat 0–1000.');
    }
    keterangan = String(p.keterangan || '').trim();
    if (keterangan.length > 500) throw new Error('Keterangan maksimal 500 karakter.');
  } else if (kind !== 'PULANG') {
    throw new Error('Jenis absensi tidak dikenal.');
  }

  return withLock_(() => {
    invalidateRows_('Absensi');
    invalidateRows_('AbsensiMeta');
    const a = findAttendanceForSession_(u.UserID, s.JadwalID, date);

    if (kind === 'MASUK') {
      if (attendanceAlreadyRecorded_(a)) {
        throw new Error('Anda sudah melakukan absensi untuk jadwal ini pada tanggal ' + date + '. Absensi hanya dapat dilakukan satu kali.');
      }
      const photo = savePhoto_(p.photo, u.UserID);
      const time = Utilities.formatDate(now, APP.TZ, 'HH:mm:ss');
      const status = 'HADIR';
      if (a) {
        updateAttendance_(
          a.AbsensiID,
          { Nama: u.Nama, Jadwal: s.NamaJadwal, TanggalMasuk: date, JamMasuk: now, FotoMasuk: photo, StatusMasuk: status, Kelas: kelas, JumlahMurid: jumlah, Keterangan: keterangan },
          { LatitudeMasuk: gps.lat, LongitudeMasuk: gps.lng, AkurasiGPSMasuk: gps.accuracy, JarakDariPondokMasuk: Math.round(gps.distance), UpdatedAt: now }
        );
      } else {
        appendAttendance_({
          AbsensiID: id_(),
          UserID: u.UserID,
          JadwalID: s.JadwalID,
          Nama: u.Nama,
          Jadwal: s.NamaJadwal,
          Tanggal: date,
          JamMasuk: now,
          FotoMasuk: photo,
          LatitudeMasuk: gps.lat,
          LongitudeMasuk: gps.lng,
          AkurasiGPSMasuk: gps.accuracy,
          StatusMasuk: status,
          JamPulang: '',
          LatitudePulang: '',
          LongitudePulang: '',
          AkurasiGPSPulang: '',
          StatusPulang: 'BELUM_PULANG',
          JarakDariPondokMasuk: Math.round(gps.distance),
          JarakDariPondokPulang: '',
          Kelas: kelas,
          JumlahMuridHadir: jumlah,
          Keterangan: keterangan,
          CreatedAt: now,
          UpdatedAt: now
        });
      }
      log_(u.UserID, 'ABSEN_MASUK', s.NamaJadwal + ' ' + date + ' | ' + kelas + ' | murid hadir ' + jumlah);
      return { status, statusLabel: 'Hadir', time, kelas, jumlahMuridHadir: jumlah, tanggal: date };
    }

    if (!a || !a.JamMasuk) throw new Error('Anda belum melakukan absensi masuk untuk jadwal ini.');
    if (!['HADIR', 'TERLAMBAT'].includes(a.StatusMasuk)) {
      throw new Error('Absensi pulang hanya tersedia untuk status Hadir atau Terlambat.');
    }
    if (a.JamPulang) throw new Error('Absensi pulang sudah tercatat.');
    updateAttendance_(
      a.AbsensiID,
      {},
      { JamPulang: now, LatitudePulang: gps.lat, LongitudePulang: gps.lng, AkurasiGPSPulang: gps.accuracy, StatusPulang: 'SUDAH_PULANG', JarakDariPondokPulang: Math.round(gps.distance), UpdatedAt: now }
    );
    log_(u.UserID, 'ABSEN_PULANG', s.NamaJadwal + ' ' + date);
    return { status: 'SUDAH_PULANG', time: Utilities.formatDate(now, APP.TZ, 'HH:mm:ss'), tanggal: date };
  });
}

function markAttendanceStatus_(u, p) {
  requireRole_(u, 'USTADZ');
  const status = String(p.status || '').toUpperCase();
  if (!['IZIN', 'SAKIT'].includes(status)) throw new Error('Status absensi tidak valid.');
  const s = indexBy_('Jadwal', 'JadwalID').get(String(p.jadwalId || ''));
  if (!s || s.Status !== 'AKTIF') throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
  const now = now_(), date = scheduleDate_(s, now);
  if (!isAssigned_(u.UserID, s.JadwalID, date)) throw new Error('Jadwal tidak berlaku untuk akun Anda.');
  const keterangan = String(p.keterangan || '').trim();
  if (keterangan.length > 500) throw new Error('Keterangan maksimal 500 karakter.');

  return withLock_(() => {
    invalidateRows_('Absensi');
    invalidateRows_('AbsensiMeta');
    const a = findAttendanceForSession_(u.UserID, s.JadwalID, date);
    if (attendanceAlreadyRecorded_(a)) {
      throw new Error('Anda sudah melakukan absensi untuk jadwal ini pada tanggal ' + date + '. Absensi hanya dapat dilakukan satu kali.');
    }
    const photo = savePhoto_(p.photo, u.UserID);
    const time = Utilities.formatDate(now, APP.TZ, 'HH:mm:ss');
    if (a) {
      updateAttendance_(
        a.AbsensiID,
        { Nama: u.Nama, Jadwal: s.NamaJadwal, TanggalMasuk: date, JamMasuk: now, FotoMasuk: photo, StatusMasuk: status, Keterangan: keterangan },
        { UpdatedAt: now }
      );
    } else {
      appendAttendance_({
        AbsensiID: id_(),
        UserID: u.UserID,
        JadwalID: s.JadwalID,
        Nama: u.Nama,
        Jadwal: s.NamaJadwal,
        Tanggal: date,
        JamMasuk: now,
        FotoMasuk: photo,
        LatitudeMasuk: '',
        LongitudeMasuk: '',
        AkurasiGPSMasuk: '',
        StatusMasuk: status,
        JamPulang: '',
        LatitudePulang: '',
        LongitudePulang: '',
        AkurasiGPSPulang: '',
        StatusPulang: 'BELUM_PULANG',
        JarakDariPondokMasuk: '',
        JarakDariPondokPulang: '',
        Kelas: '',
        JumlahMuridHadir: '',
        Keterangan: keterangan,
        CreatedAt: now,
        UpdatedAt: now
      });
    }
    log_(u.UserID, 'ABSEN_' + status, s.NamaJadwal + ' ' + date);
    return { status, statusLabel: status === 'IZIN' ? 'Izin' : 'Sakit', time, tanggal: date };
  });
}

function attendanceHistory_(u, p) {
  const opts = u.Role === 'PIMPINAN'
    ? (p.userId ? { userId: String(p.userId) } : {})
    : { userId: String(u.UserID) };
  const all = attendanceRows_(opts);
  const userById = indexBy_('Users', 'UserID');
  const scheduleById = indexBy_('Jadwal', 'JadwalID');
  const from = p.from ? dateOnly_(p.from) : '';
  const to = p.to ? dateOnly_(p.to) : '';

  return all
    .filter(a =>
      (!from || dateOnly_(a.Tanggal) >= from) &&
      (!to || dateOnly_(a.Tanggal) <= to) &&
      (!p.userId || a.UserID === p.userId) &&
      (!p.jadwalId || a.JadwalID === p.jadwalId) &&
      (!p.status || a.StatusMasuk === p.status || (p.status === 'HADIR' && a.StatusMasuk === 'TERLAMBAT'))
    )
    .sort((a, b) => String(b.Tanggal).localeCompare(String(a.Tanggal)) || String(b.JamMasuk).localeCompare(String(a.JamMasuk)))
    .map(a => {
      const x = userById.get(String(a.UserID));
      const s = scheduleById.get(String(a.JadwalID));
      const o = {
        ...a,
        StatusMasuk: a.StatusMasuk === 'TERLAMBAT' ? 'HADIR' : a.StatusMasuk,
        namaUstadz: x ? x.Nama : (a.Nama || '-'),
        namaJadwal: s ? s.NamaJadwal : (a.Jadwal || '-')
      };
      if (u.Role !== 'PIMPINAN') {
        delete o.FotoMasuk;
        delete o.LatitudeMasuk;
        delete o.LongitudeMasuk;
        delete o.AkurasiGPSMasuk;
        delete o.JarakDariPondokMasuk;
        delete o.LatitudePulang;
        delete o.LongitudePulang;
        delete o.AkurasiGPSPulang;
        delete o.JarakDariPondokPulang;
      }
      return o;
    });
}

function photoForAdmin_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const a = attendanceRows_().find(x => String(x.AbsensiID) === String(p.absensiId));
  if (!a) throw new Error('Data absensi tidak ditemukan.');
  const file = resolveAttendancePhotoFile_(a);
  if (!file) throw new Error('Foto selfie tidak ditemukan di folder Drive. Periksa folder foto dan data absensi.');
  return photoData_(file);
}

function dashboardAdmin_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const date = dateOnly_(String(p.date || dateKey_(now_())));
  const users = activeUstadz_();
  const schedules = rows_('Jadwal').filter(s => scheduleRunsOn_(s, date));
  const abs = attendanceRows_({ date });
  const todayRows = [];
  const attendanceByKey = new Map(abs.map(x => [String(x.UserID) + '|' + String(x.JadwalID), x]));

  let hadir = 0, izin = 0, sakit = 0, belumAbsen = 0;
  schedules.forEach(s => users.forEach(user => {
    const a = attendanceByKey.get(String(user.UserID) + '|' + String(s.JadwalID)) || null;
    const statusMasuk = a && a.JamMasuk
      ? (a.StatusMasuk === 'TERLAMBAT' ? 'HADIR' : a.StatusMasuk)
      : 'BELUM_ABSEN';

    if (statusMasuk === 'HADIR') hadir++;
    else if (statusMasuk === 'IZIN') izin++;
    else if (statusMasuk === 'SAKIT') sakit++;
    else belumAbsen++;

    todayRows.push({
      absensiId: a ? a.AbsensiID : '',
      userId: user.UserID,
      namaUstadz: user.Nama,
      namaJadwal: s.NamaJadwal,
      jadwalId: s.JadwalID,
      jamMasuk: a && a.JamMasuk ? Utilities.formatDate(new Date(a.JamMasuk), APP.TZ, 'HH:mm') : '-',
      statusMasuk,
      fotoAda: !!(a && a.FotoMasuk),
      keterangan: a ? a.Keterangan || '' : '',
      kelas: a ? a.Kelas || '' : '',
      jumlahMuridHadir: a && a.JumlahMuridHadir !== '' && a.JumlahMuridHadir !== undefined ? Number(a.JumlahMuridHadir) : null,
      jarak: a ? a.JarakDariPondokMasuk : ''
    });
  }));

  return {
    date,
    totalUstadz: users.length,
    totalSesi: schedules.length,
    totalPemeriksaan: todayRows.length,
    hadir,
    izin,
    sakit,
    belumAbsen,
    rows: todayRows,
    schedules
  };
}
