/***** MODULE: Jadwal.gs *****/
function activeUstadz_() {
  return rows_('Users').filter(x => x.Role === 'USTADZ' && x.Status === 'AKTIF');
}

function listSchedules_(u) {
  const users = activeUstadz_().map(x => ({ userId: x.UserID, nama: x.Nama }));
  return rows_('Jadwal').map(s => ({ ...s, petugas: users }));
}

function saveSchedule_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const name = String(p.namaJadwal || '').trim();
  const start = String(p.jamMulai || '');
  const end = String(p.jamSelesai || '');
  if (!name || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end)) {
    throw new Error('Nama jadwal dan jam mulai/selesai wajib valid.');
  }
  const tolerance = Math.max(0, Math.min(240, Number(p.toleransi || 0)));
  const days = Array.isArray(p.hariAktif) ? p.hariAktif.join(',') : String(p.hariAktif || '1,2,3,4,5,6,7');
  const validDays = days.split(',').map(x => x.trim()).filter(x => /^[1-7]$/.test(x));
  if (!validDays.length) throw new Error('Pilih minimal satu hari aktif.');
  const status = p.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

  if (p.jadwalId) {
    if (!updateById_('Jadwal', 'JadwalID', p.jadwalId, {
      NamaJadwal: name,
      JamMulai: start,
      JamSelesai: end,
      BatasTerlambatMenit: tolerance,
      HariAktif: [...new Set(validDays)].join(','),
      Status: status,
      UpdatedAt: now_()
    })) {
      throw new Error('Jadwal yang akan diubah tidak ditemukan.');
    }
    log_(u.UserID, 'UBAH_JADWAL', name);
    return p.jadwalId;
  }

  const id = id_();
  append_('Jadwal', {
    JadwalID: id,
    NamaJadwal: name,
    JamMulai: start,
    JamSelesai: end,
    BatasTerlambatMenit: tolerance,
    HariAktif: [...new Set(validDays)].join(','),
    Status: status,
    CreatedAt: now_(),
    UpdatedAt: now_()
  });
  log_(u.UserID, 'BUAT_JADWAL', name);
  return id;
}

function assignStaff_(u, p) {
  requireRole_(u, 'PIMPINAN');
  const schedule = indexBy_('Jadwal', 'JadwalID').get(String(p.jadwalId));
  const staff = indexBy_('Users', 'UserID').get(String(p.userId));
  if (!schedule || schedule.Status !== 'AKTIF' || !staff || staff.Role !== 'USTADZ' || staff.Status !== 'AKTIF') {
    throw new Error('Jadwal atau akun ustadz tidak valid.');
  }
  const from = String(p.tanggalMulai || dateKey_(now_())), to = String(p.tanggalSelesai || '');
  if (to && to < from) throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
  const existing = rows_('JadwalPetugas').find(
    a => a.JadwalID === p.jadwalId && a.UserID === p.userId && a.Status === 'AKTIF' &&
      (!a.TanggalSelesai || a.TanggalSelesai >= from) && (!to || a.TanggalMulai <= to)
  );
  if (existing) throw new Error('Penugasan aktif dengan periode tersebut sudah ada.');
  const id = id_();
  append_('JadwalPetugas', {
    PenugasanID: id,
    JadwalID: p.jadwalId,
    UserID: p.userId,
    TanggalMulai: from,
    TanggalSelesai: to,
    Status: 'AKTIF',
    DibuatOleh: u.UserID,
    CreatedAt: now_()
  });
  log_(u.UserID, 'TAMBAH_PENUGASAN', staff.Nama + ' - ' + schedule.NamaJadwal);
  return id;
}

function removeAssignment_(u, p) {
  requireRole_(u, 'PIMPINAN');
  if (!updateById_('JadwalPetugas', 'PenugasanID', p.penugasanId, { Status: 'NONAKTIF' })) {
    throw new Error('Penugasan tidak ditemukan.');
  }
  log_(u.UserID, 'NONAKTIFKAN_PENUGASAN', p.penugasanId);
  return true;
}

function scheduleDate_(schedule, now) {
  const today = dateKey_(now), time = Utilities.formatDate(now, APP.TZ, 'HH:mm');
  if (schedule.JamMulai > schedule.JamSelesai && time <= schedule.JamSelesai) {
    const d = new Date(now.getTime() - 86400000);
    return dateKey_(d);
  }
  return today;
}

function dayOfWeekKey_(date) {
  const p = String(date).split('-').map(Number);
  return String(new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).getUTCDay() || 7);
}

function scheduleRunsOn_(schedule, date) {
  return schedule.Status === 'AKTIF' &&
    (!schedule.HariAktif || String(schedule.HariAktif).split(',').map(x => x.trim()).includes(dayOfWeekKey_(date)));
}

function isAssigned_(userId, scheduleId, date) {
  const user = indexBy_('Users', 'UserID').get(String(userId));
  const schedule = indexBy_('Jadwal', 'JadwalID').get(String(scheduleId));
  return !!(user && user.Role === 'USTADZ' && user.Status === 'AKTIF' && schedule && scheduleRunsOn_(schedule, date));
}

function todayScheduleForUser_(u) {
  requireRole_(u, 'USTADZ');
  const now = now_();
  const users = activeUstadz_().map(x => ({ userId: x.UserID, nama: x.Nama }));
  // Muat seluruh absensi milik ustadz ini sekali saja, lalu indeks berdasarkan JadwalID|Tanggal
  const userAttendance = attendanceRows_({ userId: String(u.UserID) });
  const attMap = new Map();
  for (let i = 0; i < userAttendance.length; i++) {
    const a = userAttendance[i];
    const key = String(a.JadwalID) + '|' + dateOnly_(a.Tanggal);
    const prev = attMap.get(key);
    if (!prev || (!attendanceAlreadyRecorded_(prev) && attendanceAlreadyRecorded_(a))) {
      attMap.set(key, a);
    }
  }

  return rows_('Jadwal')
    .filter(s => s.Status === 'AKTIF')
    .map(s => {
      const sessionDate = scheduleDate_(s, now);
      if (!scheduleRunsOn_(s, sessionDate)) return null;
      const attendance = attMap.get(String(s.JadwalID) + '|' + sessionDate) || null;
      return {
        ...s,
        sessionDate,
        petugas: users,
        ditugaskan: true,
        absensi: attendance
      };
    })
    .filter(Boolean);
}
