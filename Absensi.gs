// Abstraksi penyimpanan: sheet Absensi berisi kolom operasional yang diminta,
// sedangkan identitas internal/GPS/pulang disimpan pada sheet pendamping AbsensiMeta.
function attendanceRows_(){
  const visible=rows_('Absensi'), meta=rows_('AbsensiMeta');
  const metaById=new Map(meta.map(x=>[String(x.AbsensiID),x]));
  const users=rows_('Users'), schedules=rows_('Jadwal');
  const userByName=new Map(users.map(x=>[String(x.Nama),x]));
  const schedByName=new Map(schedules.map(x=>[String(x.NamaJadwal),x]));
  return visible.map(a=>{
    const id=String(a['absensiid']);
    const m=metaById.get(id)||{};
    const user=m.UserID?null:userByName.get(String(a['nama']));
    const schedule=m.JadwalID?null:schedByName.get(String(a['jadwal']));
    return {
      ...a, ...m,
      AbsensiID:id, Nama:a['nama'], Jadwal:a['jadwal'],
      UserID:m.UserID||(user?user.UserID:''),
      JadwalID:m.JadwalID||(schedule?schedule.JadwalID:''),
      Tanggal:a['tanggal masuk'],
      JumlahMuridHadir:a['jumlah murid'],
      JamMasuk:a['jam masuk'],
      FotoMasuk:a['foto masuk'],
      StatusMasuk:a['status masuk'],
      Keterangan:a['keterangan'],
      Kelas:a['kelas']
    };
  });
}
function appendAttendance_(record){
  append_('Absensi',{
    'absensiid':record.AbsensiID, 'nama':record.Nama, 'jadwal':record.Jadwal,
    'tanggal masuk':record.Tanggal, 'jam masuk':record.JamMasuk,
    'status masuk':record.StatusMasuk, 'foto masuk':record.FotoMasuk,
    'kelas':record.Kelas, 'jumlah murid':record.JumlahMuridHadir,
    'keterangan':record.Keterangan
  });
  append_('AbsensiMeta',{
    AbsensiID:record.AbsensiID,UserID:record.UserID,JadwalID:record.JadwalID,
    LatitudeMasuk:record.LatitudeMasuk||'',LongitudeMasuk:record.LongitudeMasuk||'',
    AkurasiGPSMasuk:record.AkurasiGPSMasuk||'',JamPulang:record.JamPulang||'',
    LatitudePulang:record.LatitudePulang||'',LongitudePulang:record.LongitudePulang||'',
    AkurasiGPSPulang:record.AkurasiGPSPulang||'',StatusPulang:record.StatusPulang||'BELUM_PULANG',
    JarakDariPondokMasuk:record.JarakDariPondokMasuk||'',JarakDariPondokPulang:record.JarakDariPondokPulang||'',
    CreatedAt:record.CreatedAt||now_(),UpdatedAt:record.UpdatedAt||now_()
  });
}
function updateAttendance_(id,visiblePatch,metaPatch){
  const map={Nama:'nama',Jadwal:'jadwal',TanggalMasuk:'tanggal masuk',JamMasuk:'jam masuk',StatusMasuk:'status masuk',FotoMasuk:'foto masuk',Kelas:'kelas',JumlahMurid:'jumlah murid',Keterangan:'keterangan'};
  const patch={};Object.keys(visiblePatch||{}).forEach(k=>patch[map[k]||k]=visiblePatch[k]);
  if(Object.keys(patch).length&&!updateById_('Absensi','absensiid',id,patch))throw new Error('Catatan absensi tidak ditemukan.');
  if(metaPatch&&Object.keys(metaPatch).length&&!updateById_('AbsensiMeta','AbsensiID',id,metaPatch))throw new Error('Metadata absensi tidak ditemukan. Jalankan migrasi format sheet Absensi.');
  return true;
}

// Satu catatan absensi per ustadz, jadwal, dan tanggal sesi.
function attendanceAlreadyRecorded_(a){
if(!a)return false;
const status=String(a.StatusMasuk||'').toUpperCase();
return !!a.JamMasuk||['HADIR','TERLAMBAT','IZIN','SAKIT'].includes(status);
}
function findAttendanceForSession_(userId,scheduleId,date){
const targetDate=dateOnly_(date);
const matches=attendanceRows_().filter(a=>String(a.UserID)===String(userId)&&String(a.JadwalID)===String(scheduleId)&&dateOnly_(a.Tanggal)===targetDate);
return matches.find(attendanceAlreadyRecorded_)||matches[0]||null;
}

function markAttendance_(u,p,kind){
requireRole_(u,'USTADZ');
return withLock_(()=>{
const s=rows_('Jadwal').find(x=>x.JadwalID===p.jadwalId&&x.Status==='AKTIF');
if(!s)throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
const now=now_(),date=scheduleDate_(s,now);
if(!isAssigned_(u.UserID,s.JadwalID,date))throw new Error('Akun ustadz tidak aktif atau jadwal tidak berlaku hari ini.');
const gps=validateGps_(p.gps||{});
let a=findAttendanceForSession_(u.UserID,s.JadwalID,date);
if(kind==='MASUK'){
if(attendanceAlreadyRecorded_(a))throw new Error('Anda sudah melakukan absensi untuk jadwal ini pada tanggal '+date+'. Absensi hanya dapat dilakukan satu kali.');
const kelas=String(p.kelas||'').trim();
const jumlah=Number(p.jumlahMuridHadir);
if(!kelas||kelas.length>50)throw new Error('Kelas wajib diisi (maksimal 50 karakter).');
if(!Number.isInteger(jumlah)||jumlah<0||jumlah>1000)throw new Error('Jumlah murid hadir harus berupa bilangan bulat 0–1000.');
const keterangan=String(p.keterangan||'').trim();

if(keterangan.length>500){
throw new Error('Keterangan maksimal 500 karakter.');
}
const photo=savePhoto_(p.photo,u.UserID);
const time=Utilities.formatDate(now,APP.TZ,'HH:mm:ss');
// Kebijakan terbaru: seluruh absensi masuk yang berhasil dicatat berstatus HADIR.
const status='HADIR';
if(a){
updateAttendance_(a.AbsensiID,{Nama:u.Nama,Jadwal:s.NamaJadwal,TanggalMasuk:date,JamMasuk:now,FotoMasuk:photo,StatusMasuk:status,Kelas:kelas,JumlahMurid:jumlah,Keterangan:keterangan},{LatitudeMasuk:gps.lat,LongitudeMasuk:gps.lng,AkurasiGPSMasuk:gps.accuracy,JarakDariPondokMasuk:Math.round(gps.distance),UpdatedAt:now});
}else{
appendAttendance_({AbsensiID:id_(),UserID:u.UserID,JadwalID:s.JadwalID,Nama:u.Nama,Jadwal:s.NamaJadwal,Tanggal:date,JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:gps.lat,LongitudeMasuk:gps.lng,AkurasiGPSMasuk:gps.accuracy,StatusMasuk:status,JamPulang:'',LatitudePulang:'',LongitudePulang:'',AkurasiGPSPulang:'',StatusPulang:'BELUM_PULANG',JarakDariPondokMasuk:Math.round(gps.distance),JarakDariPondokPulang:'',Kelas:kelas,JumlahMuridHadir:jumlah,Keterangan:keterangan,CreatedAt:now,UpdatedAt:now});
}
log_(u.UserID,'ABSEN_MASUK',s.NamaJadwal+' '+date+' | '+kelas+' | murid hadir '+jumlah);
return {status,statusLabel:'Hadir',time,kelas,jumlahMuridHadir:jumlah,tanggal:date};
}
if(kind==='PULANG'){
if(!a||!a.JamMasuk)throw new Error('Anda belum melakukan absensi masuk untuk jadwal ini.');
if(!['HADIR','TERLAMBAT'].includes(a.StatusMasuk)){
throw new Error('Absensi pulang hanya tersedia untuk status Hadir atau Terlambat.');
}
if(a.JamPulang)throw new Error('Absensi pulang sudah tercatat.');
updateAttendance_(a.AbsensiID,{}, {JamPulang:now,LatitudePulang:gps.lat,LongitudePulang:gps.lng,AkurasiGPSPulang:gps.accuracy,StatusPulang:'SUDAH_PULANG',JarakDariPondokPulang:Math.round(gps.distance),UpdatedAt:now});
log_(u.UserID,'ABSEN_PULANG',s.NamaJadwal+' '+date);
return {status:'SUDAH_PULANG',time:Utilities.formatDate(now,APP.TZ,'HH:mm:ss'),tanggal:date};
}
throw new Error('Jenis absensi tidak dikenal.');
});
}
function markAttendanceStatus_(u,p){
requireRole_(u,'USTADZ');
return withLock_(()=>{
const status=String(p.status||'').toUpperCase();
if(!['IZIN','SAKIT'].includes(status))throw new Error('Status absensi tidak valid.');
const s=rows_('Jadwal').find(x=>x.JadwalID===p.jadwalId&&x.Status==='AKTIF');
if(!s)throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
const now=now_(),date=scheduleDate_(s,now);
if(!isAssigned_(u.UserID,s.JadwalID,date))throw new Error('Jadwal tidak berlaku untuk akun Anda.');
const keterangan=String(p.keterangan||'').trim();
if(keterangan.length>500)throw new Error('Keterangan maksimal 500 karakter.');
const a=findAttendanceForSession_(u.UserID,s.JadwalID,date);
if(attendanceAlreadyRecorded_(a))throw new Error('Anda sudah melakukan absensi untuk jadwal ini pada tanggal '+date+'. Absensi hanya dapat dilakukan satu kali.');
const photo=savePhoto_(p.photo,u.UserID);
const time=Utilities.formatDate(now,APP.TZ,'HH:mm:ss');
if(a){
updateAttendance_(a.AbsensiID,{Nama:u.Nama,Jadwal:s.NamaJadwal,TanggalMasuk:date,JamMasuk:now,FotoMasuk:photo,StatusMasuk:status,Keterangan:keterangan},{UpdatedAt:now});
}else{
appendAttendance_({AbsensiID:id_(),UserID:u.UserID,JadwalID:s.JadwalID,Nama:u.Nama,Jadwal:s.NamaJadwal,Tanggal:date,JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:'',LongitudeMasuk:'',AkurasiGPSMasuk:'',StatusMasuk:status,JamPulang:'',LatitudePulang:'',LongitudePulang:'',AkurasiGPSPulang:'',StatusPulang:'BELUM_PULANG',JarakDariPondokMasuk:'',JarakDariPondokPulang:'',Kelas:'',JumlahMuridHadir:'',Keterangan:keterangan,CreatedAt:now,UpdatedAt:now});
}
log_(u.UserID,'ABSEN_'+status,s.NamaJadwal+' '+date);
return {status,statusLabel:status==='IZIN'?'Izin':'Sakit',time,tanggal:date};
});
}
function attendanceHistory_(u,p){
const all=attendanceRows_().filter(a=>u.Role==='PIMPINAN'||a.UserID===u.UserID);
const userMap=new Map(rows_('Users').map(z=>[String(z.UserID),z]));
const schedMap=new Map(rows_('Jadwal').map(z=>[String(z.JadwalID),z]));
const fromDate=p.from?dateOnly_(p.from):'',toDate=p.to?dateOnly_(p.to):'';
return all.filter(a=>(!fromDate||dateOnly_(a.Tanggal)>=fromDate)&&(!toDate||dateOnly_(a.Tanggal)<=toDate)&&(!p.userId||a.UserID===p.userId)&&(!p.jadwalId||a.JadwalID===p.jadwalId)&&(!p.status||a.StatusMasuk===p.status||(p.status==='HADIR'&&a.StatusMasuk==='TERLAMBAT')))
.sort((a,b)=>String(b.Tanggal).localeCompare(String(a.Tanggal))||String(b.JamMasuk).localeCompare(String(a.JamMasuk)))
.map(a=>{const x=userMap.get(String(a.UserID)),s=schedMap.get(String(a.JadwalID)),o={...a,StatusMasuk:a.StatusMasuk==='TERLAMBAT'?'HADIR':a.StatusMasuk,namaUstadz:x?x.Nama:(a.Nama||'-'),namaJadwal:s?s.NamaJadwal:(a.Jadwal||'-')};if(u.Role!=='PIMPINAN'){delete o.FotoMasuk;delete o.LatitudeMasuk;delete o.LongitudeMasuk;delete o.AkurasiGPSMasuk;delete o.JarakDariPondokMasuk;delete o.LatitudePulang;delete o.LongitudePulang;delete o.AkurasiGPSPulang;delete o.JarakDariPondokPulang;}return o;});
}
function photoForAdmin_(u,p){requireRole_(u,'PIMPINAN');const a=attendanceRows_().find(x=>String(x.AbsensiID)===String(p.absensiId));if(!a)throw new Error('Data absensi tidak ditemukan.');const file=resolveAttendancePhotoFile_(a);if(!file)throw new Error('Foto selfie tidak ditemukan di folder Drive. Periksa folder foto dan data absensi.');return photoData_(file);}
function dashboardAdmin_(u,p){
requireRole_(u,'PIMPINAN');
const date=dateOnly_(p.date||dateKey_(now_())),users=activeUstadz_(),schedules=rows_('Jadwal').filter(s=>scheduleRunsOn_(s,date)),abs=attendanceRows_().filter(x=>dateOnly_(x.Tanggal)===date),todayRows=[];
const attendanceByKey=new Map(abs.map(x=>[String(x.UserID)+'|'+String(x.JadwalID),x]));
let hadir=0,izin=0,sakit=0,belumAbsen=0;
schedules.forEach(s=>users.forEach(user=>{
const a=attendanceByKey.get(String(user.UserID)+'|'+String(s.JadwalID))||null;
const statusMasuk=a&&a.JamMasuk?(a.StatusMasuk==='TERLAMBAT'?'HADIR':a.StatusMasuk):'BELUM_ABSEN';
if(statusMasuk==='HADIR')hadir++;else if(statusMasuk==='IZIN')izin++;else if(statusMasuk==='SAKIT')sakit++;else belumAbsen++;
todayRows.push({absensiId:a?a.AbsensiID:'',userId:user.UserID,namaUstadz:user.Nama,namaJadwal:s.NamaJadwal,jadwalId:s.JadwalID,jamMasuk:a&&a.JamMasuk?Utilities.formatDate(new Date(a.JamMasuk),APP.TZ,'HH:mm'):'-',statusMasuk,fotoAda:!!(a&&a.FotoMasuk),keterangan:a?a.Keterangan||'':'',kelas:a?a.Kelas||'':'',jumlahMuridHadir:a&&a.JumlahMuridHadir!==''&&a.JumlahMuridHadir!==undefined?Number(a.JumlahMuridHadir):null,jarak:a?a.JarakDariPondokMasuk:''});
}));
return {
date,
totalUstadz:users.length,
totalSesi:schedules.length,
totalPemeriksaan:todayRows.length,
hadir,
izin,
sakit,
belumAbsen,
rows:todayRows,
schedules
};
}
