/***** MODULE: Code.gs *****/
function doPost(e) {
  const t0 = Date.now();
  resetRequestCache_();
  try {
    if (!e || !e.postData || typeof e.postData.contents !== 'string') {
      throw new Error('Endpoint ini harus dipanggil melalui permintaan POST aplikasi.');
    }
    const p = JSON.parse(e.postData.contents || '{}');
    const expected = PropertiesService.getScriptProperties().getProperty('PROXY_SECRET');
    if (!expected || p.proxySecret !== expected) throw new Error('Akses server tidak sah.');
    const result = dispatch_(p);
    const ms = Date.now() - t0;
    return json_({ ok: true, data: result, meta: { gasMs: ms } });
  } catch (err) {
    console.error(err.stack || err);
    return json_({ ok: false, message: err.message || 'Terjadi kesalahan pada server.' });
  }
}

function doGet() {
  return json_({
    ok: true,
    message: APP.NAME + ' backend aktif',
    time: Utilities.formatDate(now_(), APP.TZ, 'yyyy-MM-dd HH:mm:ss')
  });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function dispatch_(p) {
  const action = String(p.action || '');
  if (action === 'login') return login_(p);
  if (action === 'branding') return getBranding_();
  const u = requireUser_(p.token);
  switch (action) {
    case 'logout': return logout_(u, p.token);
    case 'me': return publicUser_(u);
    case 'bootstrapUstadz': return bootstrapUstadz_(u);
    case 'bootstrapAdmin': return bootstrapAdmin_(u, p);
    case 'changePassword': return changePassword_(u, p);
    case 'changeUsername': return changeUsername_(u, p);
    case 'createUser': return createUser_(u, p);
    case 'listUsers': return listUsers_(u);
    case 'editUser': return editUser_(u, p);
    case 'resetUserPassword': return resetUserPassword_(u, p);
    case 'listSchedules': return listSchedules_(u);
    case 'saveSchedule': return saveSchedule_(u, p);
    case 'assignStaff': return assignStaff_(u, p);
    case 'removeAssignment': return removeAssignment_(u, p);
    case 'todaySchedule': return todayScheduleForUser_(u);
    case 'attendanceIn': return markAttendance_(u, p, 'MASUK');
    case 'attendanceOut': return markAttendance_(u, p, 'PULANG');
    case 'attendanceStatus': return markAttendanceStatus_(u, p);
    case 'history': return attendanceHistory_(u, p);
    case 'adminDashboard': return dashboardAdmin_(u, p);
    case 'photo': return photoForAdmin_(u, p);
    case 'getSettings': return getSettings_(u);
    case 'saveSettings': return saveSettings_(u, p);
    case 'saveLogo': return saveLogo_(u, p);
    case 'exportCsv': return reportCsv_(u, p);
    default: throw new Error('Perintah tidak dikenal: ' + action);
  }
}

// Endpoint gabungan untuk pemuatan awal agar frontend cukup 1 kali round-trip
function bootstrapUstadz_(u) {
  requireRole_(u, 'USTADZ');
  return {
    user: publicUser_(u),
    schedules: todayScheduleForUser_(u)
  };
}

function bootstrapAdmin_(u, p) {
  requireRole_(u, 'PIMPINAN');
  return {
    user: publicUser_(u),
    dashboard: dashboardAdmin_(u, p || {})
  };
}
