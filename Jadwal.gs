function activeUstadz_(){return rows_('Users').filter(x=>x.Role==='USTADZ'&&x.Status==='AKTIF');}
function listSchedules_(u){
const users=activeUstadz_();
return rows_('Jadwal').map(s=>({...s,petugas:users.map(x=>({userId:x.UserID,nama:x.Nama}))}));
}
function saveSchedule_(u,p){
requireRole_(u,'PIMPINAN');
const name=String(p.namaJadwal||'').trim(),start=String(p.jamMulai||''),end=String(p.jamSelesai||'');
if(!name||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end))throw new Error('Nama jadwal dan jam mulai/selesai wajib valid.');
const tolerance=Math.max(0,Math.min(240,Number(p.toleransi||0)));
const days=Array.isArray(p.hariAktif)?p.hariAktif.join(','):String(p.hariAktif||'1,2,3,4,5,6,7');
const validDays=days.split(',').map(x=>x.trim()).filter(x=>/^[1-7]$/.test(x));
if(!validDays.length)throw new Error('Pilih minimal satu hari aktif.');
const status=p.status==='NONAKTIF'?'NONAKTIF':'AKTIF';
if(p.jadwalId){
if(!updateById_('Jadwal','JadwalID',p.jadwalId,{NamaJadwal:name,JamMulai:start,JamSelesai:end,BatasTerlambatMenit:tolerance,HariAktif:[...new Set(validDays)].join(','),Status:status,UpdatedAt:now_()}))throw new Error('Jadwal yang akan diubah tidak ditemukan.');
log_(u.UserID,'UBAH_JADWAL',name);return p.jadwalId;
}
const id=id_();append_('Jadwal',{JadwalID:id,NamaJadwal:name,JamMulai:start,JamSelesai:end,BatasTerlambatMenit:tolerance,HariAktif:[...new Set(validDays)].join(','),Status:status,CreatedAt:now_(),UpdatedAt:now_()});
log_(u.UserID,'BUAT_JADWAL',name);return id;
}
// Penugasan lama tetap dipertahankan untuk kompatibilitas data, tetapi tidak lagi menjadi syarat absensi.
function assignStaff_(u,p){requireRole_(u,'PIMPINAN');const schedule=rows_('Jadwal').find(x=>x.JadwalID===p.jadwalId&&x.Status==='AKTIF'),staff=rows_('Users').find(x=>x.UserID===p.userId&&x.Role==='USTADZ'&&x.Status==='AKTIF');if(!schedule||!staff)throw new Error('Jadwal atau akun ustadz tidak valid.');const from=String(p.tanggalMulai||dateKey_(now_())),to=String(p.tanggalSelesai||'');if(to&&to<from)throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');const existing=rows_('JadwalPetugas').find(a=>a.JadwalID===p.jadwalId&&a.UserID===p.userId&&a.Status==='AKTIF'&&(!a.TanggalSelesai||a.TanggalSelesai>=from)&&(!to||a.TanggalMulai<=to));if(existing)throw new Error('Penugasan aktif dengan periode tersebut sudah ada.');const id=id_();append_('JadwalPetugas',{PenugasanID:id,JadwalID:p.jadwalId,UserID:p.userId,TanggalMulai:from,TanggalSelesai:to,Status:'AKTIF',DibuatOleh:u.UserID,CreatedAt:now_()});log_(u.UserID,'TAMBAH_PENUGASAN',staff.Nama+' - '+schedule.NamaJadwal);return id;}
function removeAssignment_(u,p){requireRole_(u,'PIMPINAN');if(!updateById_('JadwalPetugas','PenugasanID',p.penugasanId,{Status:'NONAKTIF'}))throw new Error('Penugasan tidak ditemukan.');log_(u.UserID,'NONAKTIFKAN_PENUGASAN',p.penugasanId);return true;}
function scheduleDate_(schedule,now){
const today=dateKey_(now),time=Utilities.formatDate(now,APP.TZ,'HH:mm');
if(schedule.JamMulai>schedule.JamSelesai&&time<=schedule.JamSelesai){const d=new Date(now.getTime()-86400000);return dateKey_(d);}
return today;
}
function dayOfWeekKey_(date){const p=String(date).split('-').map(Number);return String(new Date(Date.UTC(p[0],p[1]-1,p[2],12)).getUTCDay()||7);}
function scheduleRunsOn_(schedule,date){return schedule.Status==='AKTIF'&&(!schedule.HariAktif||String(schedule.HariAktif).split(',').map(x=>x.trim()).includes(dayOfWeekKey_(date)));}
function isAssigned_(userId,scheduleId,date){
// Semua akun ustadz aktif otomatis berhak mengikuti semua jadwal aktif.
const user=rows_('Users').find(x=>x.UserID===userId&&x.Role==='USTADZ'&&x.Status==='AKTIF');
const schedule=rows_('Jadwal').find(x=>x.JadwalID===scheduleId&&x.Status==='AKTIF');
return !!(user&&schedule&&scheduleRunsOn_(schedule,date));
}
function todayScheduleForUser_(u){
requireRole_(u,'USTADZ');
const now=now_(),users=activeUstadz_();
return rows_('Jadwal').filter(s=>s.Status==='AKTIF').map(s=>{
const sessionDate=scheduleDate_(s,now);
if(!scheduleRunsOn_(s,sessionDate))return null;
const attendance=rows_('Absensi').find(a=>a.UserID===u.UserID&&a.JadwalID===s.JadwalID&&String(a.Tanggal)===sessionDate)||null;
return {...s,sessionDate,petugas:users.map(x=>({userId:x.UserID,nama:x.Nama})),ditugaskan:true,absensi:attendance};
}).filter(Boolean);
}
