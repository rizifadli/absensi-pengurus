function markAttendance_(u,p,kind){
requireRole_(u,'USTADZ');
return withLock_(()=>{
const s=rows_('Jadwal').find(x=>x.JadwalID===p.jadwalId&&x.Status==='AKTIF');
if(!s)throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
const now=now_(),date=scheduleDate_(s,now);
if(!isAssigned_(u.UserID,s.JadwalID,date))throw new Error('Akun ustadz tidak aktif atau jadwal tidak berlaku hari ini.');
const gps=validateGps_(p.gps||{});
let a=rows_('Absensi').find(x=>x.UserID===u.UserID&&x.JadwalID===s.JadwalID&&String(x.Tanggal)===date);
if(kind==='MASUK'){
if(a&&a.JamMasuk)throw new Error('Absensi masuk untuk jadwal ini sudah tercatat.');
const kelas=String(p.kelas||'').trim();
const jumlah=Number(p.jumlahMuridHadir);
if(!kelas||kelas.length>50)throw new Error('Kelas wajib diisi (maksimal 50 karakter).');
if(!Number.isInteger(jumlah)||jumlah<0||jumlah>1000)throw new Error('Jumlah murid hadir harus berupa bilangan bulat 0–1000.');
const keterangan=String(p.keterangan||'').trim();

if(keterangan.length>500){
throw new Error('Keterangan maksimal 500 karakter.');
}
const photo=savePhoto_(p.photo,u.UserID);
const time=Utilities.formatDate(now,APP.TZ,'HH:mm:ss'),startParts=s.JamMulai.split(':').map(Number),nowParts=time.split(':').map(Number);
const startMinutes=startParts[0]*60+startParts[1],rawNowMinutes=nowParts[0]*60+nowParts[1];
const nowMinutes=(s.JamMulai>s.JamSelesai&&Utilities.formatDate(now,APP.TZ,'HH:mm')<=s.JamSelesai)?rawNowMinutes+1440:rawNowMinutes;
const limitMinutes=startMinutes+Number(s.BatasTerlambatMenit||0),status=nowMinutes<startMinutes||nowMinutes<=limitMinutes?'HADIR':'TERLAMBAT';
if(a){
updateById_('Absensi','AbsensiID',a.AbsensiID,{
JamMasuk:now,
FotoMasuk:photo,
LatitudeMasuk:gps.lat,
LongitudeMasuk:gps.lng,
AkurasiGPSMasuk:gps.accuracy,
StatusMasuk:status,
JarakDariPondokMasuk:Math.round(gps.distance),
Kelas:kelas,
JumlahMuridHadir:jumlah,
Keterangan:keterangan,
UpdatedAt:now
});
}else{
append_('Absensi',{
AbsensiID:id_(),
UserID:u.UserID,
JadwalID:s.JadwalID,
Tanggal:date,
JamMasuk:now,
FotoMasuk:photo,
LatitudeMasuk:gps.lat,
LongitudeMasuk:gps.lng,
AkurasiGPSMasuk:gps.accuracy,
StatusMasuk:status,
JamPulang:'',
LatitudePulang:'',
LongitudePulang:'',
AkurasiGPSPulang:'',
StatusPulang:'BELUM_PULANG',
JarakDariPondokMasuk:Math.round(gps.distance),
JarakDariPondokPulang:'',
Kelas:kelas,
JumlahMuridHadir:jumlah,
Keterangan:keterangan,
CreatedAt:now,
UpdatedAt:now
});
}
log_(u.UserID,'ABSEN_MASUK',s.NamaJadwal+' '+date+' | '+kelas+' | murid hadir '+jumlah);
return {status,statusLabel:status==='HADIR'?'Hadir':'Terlambat',time,kelas,jumlahMuridHadir:jumlah,tanggal:date};
}
if(kind==='PULANG'){
if(!a||!a.JamMasuk)throw new Error('Anda belum melakukan absensi masuk untuk jadwal ini.');
if(!['HADIR','TERLAMBAT'].includes(a.StatusMasuk)){
throw new Error('Absensi pulang hanya tersedia untuk status Hadir atau Terlambat.');
}
if(a.JamPulang)throw new Error('Absensi pulang sudah tercatat.');
updateById_('Absensi','AbsensiID',a.AbsensiID,{JamPulang:now,LatitudePulang:gps.lat,LongitudePulang:gps.lng,AkurasiGPSPulang:gps.accuracy,StatusPulang:'SUDAH_PULANG',JarakDariPondokPulang:Math.round(gps.distance),UpdatedAt:now});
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
const a=rows_('Absensi').find(x=>x.UserID===u.UserID&&x.JadwalID===s.JadwalID&&String(x.Tanggal)===date);
if(a&&a.JamMasuk)throw new Error('Absensi untuk jadwal ini sudah tercatat.');
const photo=savePhoto_(p.photo,u.UserID);
const time=Utilities.formatDate(now,APP.TZ,'HH:mm:ss');
if(a){
updateById_('Absensi','AbsensiID',a.AbsensiID,{JamMasuk:now,FotoMasuk:photo,StatusMasuk:status,StatusPulang:'BELUM_PULANG',Keterangan:keterangan,UpdatedAt:now});
}else{
append_('Absensi',{AbsensiID:id_(),UserID:u.UserID,JadwalID:s.JadwalID,Tanggal:date,JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:'',LongitudeMasuk:'',AkurasiGPSMasuk:'',StatusMasuk:status,JamPulang:'',LatitudePulang:'',LongitudePulang:'',AkurasiGPSPulang:'',StatusPulang:'BELUM_PULANG',JarakDariPondokMasuk:'',JarakDariPondokPulang:'',Kelas:'',JumlahMuridHadir:'',Keterangan:keterangan,CreatedAt:now,UpdatedAt:now});
}
log_(u.UserID,'ABSEN_'+status,s.NamaJadwal+' '+date);
return {status,statusLabel:status==='IZIN'?'Izin':'Sakit',time,tanggal:date};
});
}
function attendanceHistory_(u,p){
const all=rows_('Absensi').filter(a=>u.Role==='PIMPINAN'||a.UserID===u.UserID),users=rows_('Users'),schedules=rows_('Jadwal');
return all.filter(a=>(!p.from||dateOnly_(a.Tanggal)>=dateOnly_(p.from))&&(!p.to||dateOnly_(a.Tanggal)<=dateOnly_(p.to))&&(!p.userId||a.UserID===p.userId)&&(!p.jadwalId||a.JadwalID===p.jadwalId)&&(!p.status||a.StatusMasuk===p.status))
.sort((a,b)=>String(b.Tanggal).localeCompare(String(a.Tanggal))||String(b.JamMasuk).localeCompare(String(a.JamMasuk)))
.map(a=>{const x=users.find(z=>z.UserID===a.UserID),s=schedules.find(z=>z.JadwalID===a.JadwalID),o={...a,namaUstadz:x?x.Nama:'-',namaJadwal:s?s.NamaJadwal:'-'};if(u.Role!=='PIMPINAN'){delete o.FotoMasuk;delete o.LatitudeMasuk;delete o.LongitudeMasuk;delete o.AkurasiGPSMasuk;delete o.JarakDariPondokMasuk;delete o.LatitudePulang;delete o.LongitudePulang;delete o.AkurasiGPSPulang;delete o.JarakDariPondokPulang;}return o;});
}
function photoForAdmin_(u,p){requireRole_(u,'PIMPINAN');const a=rows_('Absensi').find(x=>String(x.AbsensiID)===String(p.absensiId));if(!a)throw new Error('Data absensi tidak ditemukan.');const file=resolveAttendancePhotoFile_(a);if(!file)throw new Error('Foto selfie tidak ditemukan di folder Drive. Periksa folder foto dan data absensi.');return photoData_(file);}
function dashboardAdmin_(u,p){
requireRole_(u,'PIMPINAN');
const date=String(p.date||dateKey_(now_())),users=activeUstadz_(),schedules=rows_('Jadwal').filter(s=>scheduleRunsOn_(s,date)),abs=rows_('Absensi').filter(x=>dateOnly_(x.Tanggal)===dateOnly_(date)),todayRows=[];
schedules.forEach(s=>users.forEach(user=>{
const a=abs.find(x=>x.UserID===user.UserID&&x.JadwalID===s.JadwalID);
todayRows.push({absensiId:a?a.AbsensiID:'',userId:user.UserID,namaUstadz:user.Nama,namaJadwal:s.NamaJadwal,jadwalId:s.JadwalID,jamMasuk:a&&a.JamMasuk?Utilities.formatDate(new Date(a.JamMasuk),APP.TZ,'HH:mm'):'-',statusMasuk:a&&a.JamMasuk?a.StatusMasuk:'BELUM_ABSEN',jamPulang:a&&a.JamPulang?Utilities.formatDate(new Date(a.JamPulang),APP.TZ,'HH:mm'):'-',statusPulang:a&&a.JamPulang?a.StatusPulang:'BELUM_PULANG',fotoAda:!!(a&&a.FotoMasuk),keterangan:a?a.Keterangan||'':'',kelas:a?a.Kelas||'':'',jumlahMuridHadir:a&&a.JumlahMuridHadir!==''&&a.JumlahMuridHadir!==undefined?Number(a.JumlahMuridHadir):null,jarak:a?a.JarakDariPondokMasuk:''});
}));
return {
date,
totalUstadz:users.length,
totalSesi:schedules.length,
totalPemeriksaan:todayRows.length,

hadir:todayRows.filter(
x=>x.statusMasuk==='HADIR'
).length,

terlambat:todayRows.filter(
x=>x.statusMasuk==='TERLAMBAT'
).length,

izin:todayRows.filter(
x=>x.statusMasuk==='IZIN'
).length,

sakit:todayRows.filter(
x=>x.statusMasuk==='SAKIT'
).length,

belumAbsen:todayRows.filter(
x=>x.statusMasuk==='BELUM_ABSEN'
).length,

belumPulang:todayRows.filter(
x=>['HADIR','TERLAMBAT'].includes(x.statusMasuk)&&
x.statusPulang!=='SUDAH_PULANG'
).length,

rows:todayRows,
schedules
};
}
