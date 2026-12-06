/***** BACKEND GOOGLE APPS SCRIPT — AL-UZLAH (REVISI 03-12-2026) *****/
/***** Versi gabungan: tempel seluruh isi file ini ke Code.gs. *****/


/***** MODULE: Config.gs *****/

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
    REFRESH_INTERVAL: '30000',
    FOLDER_FOTO_ID: ''
  }
};
const TABLES = {
  Users: ['UserID','Nama','Username','PasswordHash','PasswordSalt','Role','NoHP','Status','CreatedAt','UpdatedAt'],
  Jadwal: ['JadwalID','NamaJadwal','JamMulai','JamSelesai','BatasTerlambatMenit','HariAktif','Status','CreatedAt','UpdatedAt'],
  JadwalPetugas: ['PenugasanID','JadwalID','UserID','TanggalMulai','TanggalSelesai','Status','DibuatOleh','CreatedAt'],
  Absensi: ['AbsensiID','UserID','JadwalID','Tanggal','JamMasuk','FotoMasuk','LatitudeMasuk','LongitudeMasuk','AkurasiGPSMasuk','StatusMasuk','JamPulang','LatitudePulang','LongitudePulang','AkurasiGPSPulang','StatusPulang','JarakDariPondokMasuk','JarakDariPondokPulang','CreatedAt','UpdatedAt','Kelas','JumlahMuridHadir','Keterangan'],
  Pengaturan: ['Key','Value','Keterangan'],
  HariLibur: ['LiburID','Tanggal','Keterangan','Status','DibuatOleh'],
  LogAktivitas: ['LogID','UserID','Aktivitas','Detail','Waktu','IPAddress'],
  Sessions: ['SessionID','UserID','TokenHash','CreatedAt','ExpiresAt','Status']
};



/***** MODULE: Database.gs *****/

/***** MODULE: Database.gs *****/
var REQUEST_ROWS_ = Object.create(null);
var REQUEST_DB_ = null;
function resetRequestCache_(){ REQUEST_ROWS_ = Object.create(null); REQUEST_DB_ = null; }
function db_(){
  if(REQUEST_DB_) return REQUEST_DB_;
  const id=PropertiesService.getScriptProperties().getProperty('DB_ID');
  if(!id) throw new Error('Database belum disiapkan. Jalankan setupDatabase() terlebih dahulu.');
  REQUEST_DB_=SpreadsheetApp.openById(id);
  return REQUEST_DB_;
}
function rows_(name){
  if(Object.prototype.hasOwnProperty.call(REQUEST_ROWS_,name)) return REQUEST_ROWS_[name];
  const sh=db_().getSheetByName(name);
  if(!sh) throw new Error('Sheet '+name+' tidak ditemukan.');
  const lastRow=sh.getLastRow(), lastCol=sh.getLastColumn();
  if(lastRow<2 || lastCol<1) return REQUEST_ROWS_[name]=[];
  const v=sh.getRange(1,1,lastRow,lastCol).getValues(), h=v[0].map(String);
  const result=v.slice(1).filter(r=>r.some(c=>c!==''&&c!==null)).map(r=>{
    const o={}; h.forEach((k,i)=>o[k]=r[i] instanceof Date?Utilities.formatDate(r[i],APP.TZ,"yyyy-MM-dd'T'HH:mm:ss"):r[i]); return o;
  });
  REQUEST_ROWS_[name]=result; return result;
}
function invalidateRows_(name){ delete REQUEST_ROWS_[name]; }
function append_(name,obj){
  const sh=db_().getSheetByName(name);
  if(!sh||!TABLES[name]) throw new Error('Tabel '+name+' tidak tersedia.');
  const lastCol=sh.getLastColumn();
  if(!lastCol)throw new Error('Header tabel '+name+' belum tersedia. Jalankan migrasi database.');
  const headers=sh.getRange(1,1,1,lastCol).getValues()[0].map(String);
  const row=headers.map(k=>Object.prototype.hasOwnProperty.call(obj,k)?obj[k]:'');
  sh.getRange(sh.getLastRow()+1,1,1,headers.length).setValues([row]);
  invalidateRows_(name);
}
function updateById_(name,idField,id,obj){
  const sh=db_().getSheetByName(name); if(!sh) throw new Error('Sheet '+name+' tidak ditemukan.');
  const lastRow=sh.getLastRow(),lastCol=sh.getLastColumn(); if(lastRow<2||lastCol<1)return false;
  const v=sh.getRange(1,1,lastRow,lastCol).getValues(),h=v[0],c=h.indexOf(idField); if(c<0)return false;
  for(let i=1;i<v.length;i++) if(String(v[i][c])===String(id)){
    const row=v[i].slice(); h.forEach((k,j)=>{if(Object.prototype.hasOwnProperty.call(obj,k))row[j]=obj[k];});
    sh.getRange(i+1,1,1,h.length).setValues([row]); invalidateRows_(name); return true;
  }
  return false;
}
function setting_(key){const x=rows_('Pengaturan').find(r=>r.Key===key);return x?String(x.Value):String(APP.DEFAULTS[key]||'');}
function setSetting_(key,value,desc){
  const sh=db_().getSheetByName('Pengaturan'),last=sh.getLastRow();
  if(last>1){const v=sh.getRange(2,1,last-1,1).getValues();for(let i=0;i<v.length;i++)if(String(v[i][0])===key){sh.getRange(i+2,2,1,2).setValues([[value,desc||'']]);invalidateRows_('Pengaturan');return;}}
  append_('Pengaturan',{Key:key,Value:value,Keterangan:desc||''});
}
function now_(){return new Date();}
function dateKey_(d){return Utilities.formatDate(d,APP.TZ,'yyyy-MM-dd');}
function id_(){return Utilities.getUuid();}
function log_(userId,action,detail){try{append_('LogAktivitas',{LogID:id_(),UserID:userId||'',Aktivitas:action,Detail:String(detail||''),Waktu:now_(),IPAddress:''});}catch(e){console.error(e);}}
function withLock_(fn){const l=LockService.getScriptLock();l.waitLock(20000);try{return fn();}finally{l.releaseLock();}}



/***** MODULE: Auth.gs *****/

function hex_(bytes){return bytes.map(b=>(b<0?b+256:b).toString(16).padStart(2,'0')).join('');}
function hashPassword_(password,salt){let value=String(password)+String(salt);for(let i=0;i<12000;i++){value=hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8));}return value;}
function tokenHash_(token){return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(token),Utilities.Charset.UTF_8));}
function adminUsername_(){return String(PropertiesService.getScriptProperties().getProperty('ADMIN_USERNAME')||'pimpinan').trim().toLowerCase();}
function adminPassword_(){return String(PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD')||'');}
function publicUser_(u){return {userId:u.UserID,nama:u.Nama,username:u.Role==='PIMPINAN'?adminUsername_():u.Username,role:u.Role,noHp:u.NoHP||'',status:u.Status};}
function login_(p){
  const username=String(p.username||'').trim().toLowerCase(),password=String(p.password||'');
  if(!username||!password)throw new Error('Username dan password wajib diisi.');
  let u=null;
  if(username===adminUsername_()){
    u=rows_('Users').find(x=>x.Role==='PIMPINAN'&&x.Status==='AKTIF');
    if(!u||!adminPassword_()||password!==adminPassword_())throw new Error('Username atau password pimpinan salah, atau akun belum aktif.');
  }else{
    u=rows_('Users').find(x=>String(x.Username).toLowerCase()===username&&x.Role==='USTADZ');
    if(!u||u.Status!=='AKTIF'||hashPassword_(password,u.PasswordSalt)!==u.PasswordHash)throw new Error('Username atau password salah, atau akun tidak aktif.');
  }
  const token=Utilities.getUuid()+Utilities.getUuid(),created=now_(),expires=new Date(created.getTime()+APP.SESSION_HOURS*3600000);
  append_('Sessions',{SessionID:id_(),UserID:u.UserID,TokenHash:tokenHash_(token),CreatedAt:created,ExpiresAt:expires,Status:'AKTIF'});
  log_(u.UserID,'LOGIN','Login berhasil');return {token,user:publicUser_(u),expiresAt:expires.toISOString()};
}
function requireUser_(token){if(!token)throw new Error('Sesi berakhir. Silakan login kembali.');const hash=tokenHash_(token),s=rows_('Sessions').find(x=>x.TokenHash===hash&&x.Status==='AKTIF'&&new Date(x.ExpiresAt)>now_());if(!s)throw new Error('Sesi tidak valid atau sudah berakhir.');const u=rows_('Users').find(x=>x.UserID===s.UserID&&x.Status==='AKTIF');if(!u)throw new Error('Akun tidak aktif.');return u;}
function requireRole_(u,role){if(u.Role!==role)throw new Error('Anda tidak memiliki hak akses untuk tindakan ini.');}
function logout_(u,token){const hash=tokenHash_(token),sh=db_().getSheetByName('Sessions'),v=sh.getDataRange().getValues();for(let i=1;i<v.length;i++)if(v[i][2]===hash){sh.getRange(i+1,6).setValue('DICABUT');break;}log_(u.UserID,'LOGOUT','Logout');return true;}
function changePassword_(u,p){
  const current=String(p.currentPassword||''),next=String(p.newPassword||'');
  if(!current||next.length<8)throw new Error('Password baru minimal 8 karakter.');
  if(u.Role==='PIMPINAN'){
    if(!adminPassword_()||current!==adminPassword_())throw new Error('Password saat ini tidak sesuai.');
    PropertiesService.getScriptProperties().setProperty('ADMIN_PASSWORD',next);
  }else{
    const me=rows_('Users').find(x=>x.UserID===u.UserID);
    if(!me||hashPassword_(current,me.PasswordSalt)!==me.PasswordHash)throw new Error('Password saat ini tidak sesuai.');
    const salt=id_();updateById_('Users','UserID',u.UserID,{PasswordSalt:salt,PasswordHash:hashPassword_(next,salt),UpdatedAt:now_()});
  }
  log_(u.UserID,'UBAH_PASSWORD','Pengguna mengubah password');return true;
}
function changeUsername_(u,p){
  const username=String(p.username||'').trim().toLowerCase();
  if(!/^[a-z0-9._-]{4,30}$/.test(username))throw new Error('Username 4–30 karakter; gunakan huruf, angka, titik, garis bawah, atau minus.');
  if(rows_('Users').some(x=>String(x.Username).toLowerCase()===username&&x.UserID!==u.UserID))throw new Error('Username sudah digunakan.');
  if(u.Role==='PIMPINAN')PropertiesService.getScriptProperties().setProperty('ADMIN_USERNAME',username);
  if(!updateById_('Users','UserID',u.UserID,{Username:username,UpdatedAt:now_()}))throw new Error('Profil akun tidak ditemukan.');
  log_(u.UserID,'UBAH_USERNAME',username);return true;
}
function createUser_(u,p){requireRole_(u,'PIMPINAN');const nama=String(p.nama||'').trim(),username=String(p.username||'').trim().toLowerCase(),password=String(p.password||'');if(!nama||!/^[a-z0-9._-]{4,30}$/.test(username)||password.length<8)throw new Error('Nama wajib diisi, username 4–30 karakter, password minimal 8 karakter.');if(rows_('Users').some(x=>String(x.Username).toLowerCase()===username))throw new Error('Username sudah digunakan.');const salt=id_();append_('Users',{UserID:id_(),Nama:nama,Username:username,PasswordHash:hashPassword_(password,salt),PasswordSalt:salt,Role:'USTADZ',NoHP:String(p.noHp||''),Status:'AKTIF',CreatedAt:now_(),UpdatedAt:now_()});log_(u.UserID,'BUAT_AKUN',username);return true;}
function listUsers_(u){requireRole_(u,'PIMPINAN');return rows_('Users').map(publicUser_);}
function editUser_(u,p){requireRole_(u,'PIMPINAN');const target=rows_('Users').find(x=>x.UserID===p.userId&&x.Role==='USTADZ');if(!target)throw new Error('Akun tidak ditemukan.');const changes={UpdatedAt:now_()};if(p.nama!==undefined)changes.Nama=String(p.nama).trim();if(p.noHp!==undefined)changes.NoHP=String(p.noHp);if(p.status!==undefined)changes.Status=p.status==='NONAKTIF'?'NONAKTIF':'AKTIF';if(p.username!==undefined){const n=String(p.username).trim().toLowerCase();if(!/^[a-z0-9._-]{4,30}$/.test(n))throw new Error('Username 4–30 karakter tidak valid.');if(rows_('Users').some(x=>String(x.Username).toLowerCase()===n&&x.UserID!==target.UserID))throw new Error('Username sudah digunakan.');changes.Username=n;}updateById_('Users','UserID',target.UserID,changes);log_(u.UserID,'UBAH_AKUN',target.Username);return true;}
function resetUserPassword_(u,p){requireRole_(u,'PIMPINAN');const target=rows_('Users').find(x=>x.UserID===p.userId&&x.Role==='USTADZ');if(!target)throw new Error('Akun tidak ditemukan.');const pass=String(p.password||'');if(pass.length<8)throw new Error('Password minimal 8 karakter.');const salt=id_();updateById_('Users','UserID',target.UserID,{PasswordSalt:salt,PasswordHash:hashPassword_(pass,salt),UpdatedAt:now_()});log_(u.UserID,'RESET_PASSWORD',target.Username);return true;}



/***** MODULE: Jadwal.gs *****/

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
function scheduleTimeText_(value){
  if(value instanceof Date)return Utilities.formatDate(value,APP.TZ,'HH:mm');
  const text=String(value??'').trim();
  const iso=text.match(/T(\d{2}:\d{2})/);
  if(iso)return iso[1];
  const plain=text.match(/^(\d{1,2}):(\d{2})/);
  return plain?String(plain[1]).padStart(2,'0')+':'+plain[2]:text;
}
function scheduleDate_(schedule,now){
  const today=dateKey_(now),time=Utilities.formatDate(now,APP.TZ,'HH:mm'),start=scheduleTimeText_(schedule.JamMulai),end=scheduleTimeText_(schedule.JamSelesai);
  if(start>end&&time<=end){const d=new Date(now.getTime()-86400000);return dateKey_(d);}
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
    return {...s,JamMulai:scheduleTimeText_(s.JamMulai),JamSelesai:scheduleTimeText_(s.JamSelesai),sessionDate,petugas:users.map(x=>({userId:x.UserID,nama:x.Nama})),ditugaskan:true,absensi:attendance};
  }).filter(Boolean);
}



/***** MODULE: GPS.gs *****/

function validateGps_(p){const lat=Number(p.latitude),lng=Number(p.longitude),accuracy=Number(p.accuracy);if(!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(accuracy)||Math.abs(lat)>90||Math.abs(lng)>180)throw new Error('Data GPS tidak valid. Aktifkan lokasi dan coba kembali.');const rawLat=setting_('LATITUDE_PONDOK'),rawLng=setting_('LONGITUDE_PONDOK');if(rawLat===''||rawLng==='')throw new Error('Koordinat pondok belum diatur oleh pimpinan.');const baseLat=Number(rawLat),baseLng=Number(rawLng);if(!Number.isFinite(baseLat)||!Number.isFinite(baseLng)||accuracy<0)throw new Error('Koordinat pondok belum diatur oleh pimpinan.');const maxAcc=Number(setting_('MAX_AKURASI_GPS')||100);if(accuracy>maxAcc)throw new Error('Akurasi GPS '+Math.round(accuracy)+' m terlalu rendah. Coba di area terbuka.');const r=6371000,toRad=x=>x*Math.PI/180,dLat=toRad(lat-baseLat),dLng=toRad(lng-baseLng),a=Math.sin(dLat/2)**2+Math.cos(toRad(baseLat))*Math.cos(toRad(lat))*Math.sin(dLng/2)**2,distance=2*r*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)),radius=Number(setting_('RADIUS_GPS')||100);if(radius>0&&distance>radius)throw new Error('Anda berada di luar area absensi ('+Math.round(distance)+' m dari titik pondok; batas '+radius+' m).');return {lat,lng,accuracy,distance};}



/***** MODULE: Drive.gs *****/

function savePhoto_(dataUrl,userId){if(!dataUrl||typeof dataUrl!=='string')throw new Error('Foto selfie wajib dilampirkan.');const m=dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);if(!m)throw new Error('Format foto tidak didukung. Gunakan JPG, PNG, atau WEBP.');const bytes=Utilities.base64Decode(m[2]);if(bytes.length>APP.MAX_PHOTO_BYTES)throw new Error('Ukuran foto maksimal 2 MB.');let folderId=setting_('FOLDER_FOTO_ID');if(!folderId)throw new Error('Folder foto Drive belum diatur. Jalankan setupDatabase().');const folder=DriveApp.getFolderById(folderId),blob=Utilities.newBlob(bytes,'image/'+(m[1]==='jpg'?'jpeg':m[1]),'selfie_'+userId+'_'+Date.now()+'.'+m[1]);const file=folder.createFile(blob);return file.getId();}
function photoData_(fileId){const f=DriveApp.getFileById(fileId);return 'data:'+f.getMimeType()+';base64,'+Utilities.base64Encode(f.getBlob().getBytes());}



/***** MODULE: Absensi.gs *****/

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
      const keterangan=String(p.keterangan||'').trim();if(keterangan.length>500)throw new Error('Keterangan maksimal 500 karakter.');const photo=savePhoto_(p.photo,u.UserID);
      const startTime=scheduleTimeText_(s.JamMulai),endTime=scheduleTimeText_(s.JamSelesai);
      const time=Utilities.formatDate(now,APP.TZ,'HH:mm:ss'),startParts=startTime.split(':').map(Number),nowParts=time.split(':').map(Number);
      const startMinutes=startParts[0]*60+startParts[1],rawNowMinutes=nowParts[0]*60+nowParts[1];
      const nowMinutes=(startTime>endTime&&Utilities.formatDate(now,APP.TZ,'HH:mm')<=endTime)?rawNowMinutes+1440:rawNowMinutes;
      const limitMinutes=startMinutes+Number(s.BatasTerlambatMenit||0),status=nowMinutes<startMinutes||nowMinutes<=limitMinutes?'HADIR':'TERLAMBAT';
      if(a){
        updateById_('Absensi','AbsensiID',a.AbsensiID,{JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:gps.lat,LongitudeMasuk:gps.lng,AkurasiGPSMasuk:gps.accuracy,StatusMasuk:status,JarakDariPondokMasuk:Math.round(gps.distance),Kelas:kelas,JumlahMuridHadir:jumlah,Keterangan:keterangan,UpdatedAt:now});
      }else{
        append_('Absensi',{AbsensiID:id_(),UserID:u.UserID,JadwalID:s.JadwalID,Tanggal:date,JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:gps.lat,LongitudeMasuk:gps.lng,AkurasiGPSMasuk:gps.accuracy,StatusMasuk:status,JamPulang:'',LatitudePulang:'',LongitudePulang:'',AkurasiGPSPulang:'',StatusPulang:'BELUM_PULANG',JarakDariPondokMasuk:Math.round(gps.distance),JarakDariPondokPulang:'',Kelas:kelas,JumlahMuridHadir:jumlah,Keterangan:keterangan,CreatedAt:now,UpdatedAt:now});
      }
      log_(u.UserID,'ABSEN_MASUK',s.NamaJadwal+' '+date+' | '+kelas+' | murid hadir '+jumlah);
      return {status,statusLabel:status==='HADIR'?'Hadir':'Terlambat',time,kelas,jumlahMuridHadir:jumlah,tanggal:date};
    }
    if(kind==='PULANG'){
      if(!a||!a.JamMasuk)throw new Error('Anda belum melakukan absensi masuk untuk jadwal ini.');
      if(a.StatusMasuk==='IZIN'||a.StatusMasuk==='SAKIT')throw new Error('Absensi pulang tidak berlaku untuk status '+a.StatusMasuk+'.');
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
  const status=String(p.status||'').toUpperCase();
  if(status!=='IZIN'&&status!=='SAKIT')throw new Error('Status absensi tidak valid.');
  const keterangan=String(p.keterangan||'').trim();
  if(keterangan.length>500)throw new Error('Keterangan maksimal 500 karakter.');
  return withLock_(()=>{
    const s=rows_('Jadwal').find(x=>x.JadwalID===p.jadwalId&&x.Status==='AKTIF');
    if(!s)throw new Error('Jadwal tidak aktif atau tidak ditemukan.');
    const now=now_(),date=scheduleDate_(s,now);
    if(!isAssigned_(u.UserID,s.JadwalID,date))throw new Error('Akun ustadz tidak aktif atau jadwal tidak berlaku hari ini.');
    const existing=rows_('Absensi').find(x=>x.UserID===u.UserID&&x.JadwalID===s.JadwalID&&String(x.Tanggal)===date);
    if(existing&&existing.JamMasuk)throw new Error('Absensi untuk jadwal ini sudah tercatat.');
    const photo=savePhoto_(p.photo,u.UserID);
    const row={JamMasuk:now,FotoMasuk:photo,StatusMasuk:status,Keterangan:keterangan,UpdatedAt:now};
    if(existing)updateById_('Absensi','AbsensiID',existing.AbsensiID,row);
    else append_('Absensi',{AbsensiID:id_(),UserID:u.UserID,JadwalID:s.JadwalID,Tanggal:date,JamMasuk:now,FotoMasuk:photo,LatitudeMasuk:'',LongitudeMasuk:'',AkurasiGPSMasuk:'',StatusMasuk:status,JamPulang:'',LatitudePulang:'',LongitudePulang:'',AkurasiGPSPulang:'',StatusPulang:'BELUM_PULANG',JarakDariPondokMasuk:'',JarakDariPondokPulang:'',Kelas:'',JumlahMuridHadir:'',Keterangan:keterangan,CreatedAt:now,UpdatedAt:now});
    log_(u.UserID,'ABSEN_'+status,s.NamaJadwal+' '+date+(keterangan?' | '+keterangan:' | selfie tersimpan'));
    return {status,time:Utilities.formatDate(now,APP.TZ,'HH:mm:ss'),tanggal:date,keterangan};
  });
}
function attendanceHistory_(u,p){
  const all=rows_('Absensi').filter(a=>u.Role==='PIMPINAN'||a.UserID===u.UserID),users=rows_('Users'),schedules=rows_('Jadwal');
  return all.filter(a=>(!p.from||a.Tanggal>=p.from)&&(!p.to||a.Tanggal<=p.to)&&(!p.userId||a.UserID===p.userId)&&(!p.jadwalId||a.JadwalID===p.jadwalId)&&(!p.status||a.StatusMasuk===p.status))
    .sort((a,b)=>String(b.Tanggal).localeCompare(String(a.Tanggal))||String(b.JamMasuk).localeCompare(String(a.JamMasuk)))
    .map(a=>{const x=users.find(z=>z.UserID===a.UserID),s=schedules.find(z=>z.JadwalID===a.JadwalID),o={...a,namaUstadz:x?x.Nama:'-',namaJadwal:s?s.NamaJadwal:'-'};if(u.Role!=='PIMPINAN'){delete o.FotoMasuk;delete o.LatitudeMasuk;delete o.LongitudeMasuk;delete o.AkurasiGPSMasuk;delete o.JarakDariPondokMasuk;delete o.LatitudePulang;delete o.LongitudePulang;delete o.AkurasiGPSPulang;delete o.JarakDariPondokPulang;}return o;});
}
function photoForAdmin_(u,p){requireRole_(u,'PIMPINAN');const a=rows_('Absensi').find(x=>x.AbsensiID===p.absensiId);if(!a||!a.FotoMasuk)throw new Error('Foto tidak ditemukan.');return photoData_(a.FotoMasuk);}
function dashboardAdmin_(u,p){
  requireRole_(u,'PIMPINAN');
  const date=String(p.date||dateKey_(now_())),users=activeUstadz_(),schedules=rows_('Jadwal').filter(s=>scheduleRunsOn_(s,date)),abs=rows_('Absensi').filter(x=>String(x.Tanggal)===date),todayRows=[];
  schedules.forEach(s=>users.forEach(user=>{
    const a=abs.find(x=>x.UserID===user.UserID&&x.JadwalID===s.JadwalID);
    todayRows.push({absensiId:a?a.AbsensiID:'',userId:user.UserID,namaUstadz:user.Nama,namaJadwal:s.NamaJadwal,jadwalId:s.JadwalID,jamMasuk:a&&a.JamMasuk?Utilities.formatDate(new Date(a.JamMasuk),APP.TZ,'HH:mm'):'-',statusMasuk:a&&a.JamMasuk?a.StatusMasuk:'BELUM_ABSEN',jamPulang:a&&a.JamPulang?Utilities.formatDate(new Date(a.JamPulang),APP.TZ,'HH:mm'):'-',statusPulang:a&&a.JamPulang?a.StatusPulang:'BELUM_PULANG',fotoAda:!!(a&&a.FotoMasuk),kelas:a?a.Kelas||'':'',jumlahMuridHadir:a&&a.JumlahMuridHadir!==''&&a.JumlahMuridHadir!==undefined?Number(a.JumlahMuridHadir):null,keterangan:a?a.Keterangan||'':'',jarak:a?a.JarakDariPondokMasuk:''});
  }));
  return {date,totalUstadz:users.length,totalSesi:schedules.length,totalPemeriksaan:todayRows.length,hadir:todayRows.filter(x=>x.statusMasuk==='HADIR').length,izin:todayRows.filter(x=>x.statusMasuk==='IZIN').length,sakit:todayRows.filter(x=>x.statusMasuk==='SAKIT').length,terlambat:todayRows.filter(x=>x.statusMasuk==='TERLAMBAT').length,belumAbsen:todayRows.filter(x=>x.statusMasuk==='BELUM_ABSEN').length,belumPulang:todayRows.filter(x=>(x.statusMasuk==='HADIR'||x.statusMasuk==='TERLAMBAT')&&x.statusPulang!=='SUDAH_PULANG').length,rows:todayRows,schedules};
}



/***** MODULE: Settings.gs *****/

function getSettings_(u){requireRole_(u,'PIMPINAN');return {namaPondok:setting_('NAMA_PONDOK'),latitude:setting_('LATITUDE_PONDOK'),longitude:setting_('LONGITUDE_PONDOK'),radius:setting_('RADIUS_GPS'),maxAccuracy:setting_('MAX_AKURASI_GPS'),refreshInterval:setting_('REFRESH_INTERVAL')};}
function saveSettings_(u,p){requireRole_(u,'PIMPINAN');const lat=String(p.latitude??''),lng=String(p.longitude??'');if(lat&&(!Number.isFinite(Number(lat))||Math.abs(Number(lat))>90))throw new Error('Latitude tidak valid.');if(lng&&(!Number.isFinite(Number(lng))||Math.abs(Number(lng))>180))throw new Error('Longitude tidak valid.');const radius=Number(p.radius),accuracy=Number(p.maxAccuracy);if(!Number.isFinite(radius)||!(radius>=0&&radius<=2000)||!(accuracy>=5&&accuracy<=500))throw new Error('Radius harus 0–2000 meter (0 = Unlimited) dan akurasi GPS 5–500 meter.');setSetting_('NAMA_PONDOK',String(p.namaPondok||APP.NAME),'Nama pondok');setSetting_('LATITUDE_PONDOK',lat,'Latitude lokasi pondok');setSetting_('LONGITUDE_PONDOK',lng,'Longitude lokasi pondok');setSetting_('RADIUS_GPS',radius,'Radius absensi dalam meter');setSetting_('MAX_AKURASI_GPS',accuracy,'Akurasi GPS maksimum dalam meter');log_(u.UserID,'UBAH_PENGATURAN_LOKASI','Pengaturan lokasi diperbarui');return true;}
function reportCsv_(u,p){
  requireRole_(u,'PIMPINAN');const data=attendanceHistory_(u,p);
  const headers=['Tanggal','Nama Ustadz','Jadwal','Kelas','Jumlah Murid Hadir','Jam Masuk','Status Masuk','Jam Pulang','Status Pulang','Keterangan'];
  const lines=[headers,...data.map(a=>[a.Tanggal,a.namaUstadz,a.namaJadwal,a.Kelas||'',a.JumlahMuridHadir??'',a.JamMasuk?Utilities.formatDate(new Date(a.JamMasuk),APP.TZ,'HH:mm:ss'):'',a.StatusMasuk,a.JamPulang?Utilities.formatDate(new Date(a.JamPulang),APP.TZ,'HH:mm:ss'):'',a.StatusPulang,a.Keterangan||''])];
  return lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
}



/***** MODULE: Setup.gs *****/

function ensureTableSchema_(name){
  const ss=db_();let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);
  const required=TABLES[name];
  if(sh.getLastRow()===0){sh.getRange(1,1,1,required.length).setValues([required]);}
  else{
    let lastCol=Math.max(sh.getLastColumn(),1),headers=sh.getRange(1,1,1,lastCol).getValues()[0].map(x=>String(x||''));
    required.forEach(h=>{if(!headers.includes(h)){lastCol++;sh.getRange(1,lastCol).setValue(h);headers.push(h);}});
  }
  sh.setFrozenRows(1);sh.getRange(1,1,1,sh.getLastColumn()).setFontWeight('bold');
  return sh;
}
function migrateAbsensiFields(){
  resetRequestCache_();
  const sh=ensureTableSchema_('Absensi');
  resetRequestCache_();
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const result='Migrasi selesai. Kolom Kelas: '+(headers.indexOf('Kelas')+1)+', JumlahMuridHadir: '+(headers.indexOf('JumlahMuridHadir')+1)+', Keterangan: '+(headers.indexOf('Keterangan')+1)+'. Data absensi lama tetap dipertahankan.';
  Logger.log(result);return result;
}
function setupDatabase(){
  const props=PropertiesService.getScriptProperties();let ss;const existing=props.getProperty('DB_ID');
  if(existing){ss=SpreadsheetApp.openById(existing);}else{ss=SpreadsheetApp.create('Database Absensi Ustadz Al-Uzlah');props.setProperty('DB_ID',ss.getId());}
  resetRequestCache_();
  Object.keys(TABLES).forEach(name=>ensureTableSchema_(name));
  resetRequestCache_();
  let folderId=setting_('FOLDER_FOTO_ID');
  if(!folderId){const folder=DriveApp.createFolder('Foto Absensi Ustadz Al-Uzlah');folderId=folder.getId();setSetting_('FOLDER_FOTO_ID',folderId,'Folder privat bukti selfie');}
  Object.keys(APP.DEFAULTS).forEach(k=>{if(!rows_('Pengaturan').some(x=>x.Key===k))setSetting_(k,APP.DEFAULTS[k],k);});
  if(!rows_('Jadwal').length){
    [['Subuh','05:00','06:15',15],['Sore','15:30','17:00',15],['Magrib','18:00','19:00',15],['Isya','19:30','21:00',15],['Patroli','22:00','04:30',15]].forEach(x=>append_('Jadwal',{JadwalID:id_(),NamaJadwal:x[0],JamMulai:x[1],JamSelesai:x[2],BatasTerlambatMenit:x[3],HariAktif:'1,2,3,4,5,6,7',Status:'AKTIF',CreatedAt:now_(),UpdatedAt:now_()}));
  }
  resetRequestCache_();
  Logger.log('Database: '+ss.getUrl());Logger.log('Folder foto ID: '+folderId);return ss.getUrl();
}
function createInitialLeader(){const users=rows_('Users');if(users.some(x=>x.Role==='PIMPINAN'))throw new Error('Akun pimpinan sudah ada. Gunakan menu ubah password.');const username=String(PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_USERNAME')||'').trim().toLowerCase(),password=String(PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_PASSWORD')||'');if(!username||password.length<12)throw new Error('Atur Script Properties INITIAL_ADMIN_USERNAME dan INITIAL_ADMIN_PASSWORD (minimal 12 karakter) terlebih dahulu.');const salt=id_();append_('Users',{UserID:id_(),Nama:'Pimpinan Pondok',Username:username,PasswordHash:hashPassword_(password,salt),PasswordSalt:salt,Role:'PIMPINAN',NoHP:'',Status:'AKTIF',CreatedAt:now_(),UpdatedAt:now_()});PropertiesService.getScriptProperties().deleteProperty('INITIAL_ADMIN_PASSWORD');log_('SYSTEM','BUAT_PIMPINAN','Akun pimpinan awal dibuat');return 'Akun pimpinan berhasil dibuat. Password awal dihapus dari Script Properties.';}



/***** MODULE: Code.gs *****/

/***** MODULE: Code.gs *****/
function doPost(e){resetRequestCache_();try{if(!e||!e.postData||typeof e.postData.contents!=='string')throw new Error('Endpoint ini harus dipanggil melalui permintaan POST aplikasi.');const p=JSON.parse(e.postData.contents||'{}');const expected=PropertiesService.getScriptProperties().getProperty('PROXY_SECRET');if(!expected||p.proxySecret!==expected)throw new Error('Akses server tidak sah.');const result=dispatch_(p);return json_({ok:true,data:result});}catch(err){console.error(err.stack||err);return json_({ok:false,message:err.message||'Terjadi kesalahan pada server.'});}}
function doGet(){return json_({ok:true,message:APP.NAME+' backend aktif',time:Utilities.formatDate(now_(),APP.TZ,'yyyy-MM-dd HH:mm:ss')});}
function json_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function dispatch_(p){const action=String(p.action||'');if(action==='login')return login_(p);const u=requireUser_(p.token);switch(action){case'logout':return logout_(u,p.token);case'me':return publicUser_(u);case'changePassword':return changePassword_(u,p);case'changeUsername':return changeUsername_(u,p);case'createUser':return createUser_(u,p);case'listUsers':return listUsers_(u);case'editUser':return editUser_(u,p);case'resetUserPassword':return resetUserPassword_(u,p);case'listSchedules':return listSchedules_(u);case'saveSchedule':return saveSchedule_(u,p);case'assignStaff':return assignStaff_(u,p);case'removeAssignment':return removeAssignment_(u,p);case'todaySchedule':return todayScheduleForUser_(u);case'attendanceIn':return markAttendance_(u,p,'MASUK');case'attendanceStatus':return markAttendanceStatus_(u,p);case'attendanceOut':return markAttendance_(u,p,'PULANG');case'history':return attendanceHistory_(u,p);case'adminDashboard':return dashboardAdmin_(u,p);case'photo':return photoForAdmin_(u,p);case'getSettings':return getSettings_(u);case'saveSettings':return saveSettings_(u,p);case'exportCsv':return reportCsv_(u,p);default:throw new Error('Perintah tidak dikenal: '+action);}}
