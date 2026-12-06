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
const result='Migrasi selesai. Kolom Kelas: '+(headers.indexOf('Kelas')+1)+', JumlahMuridHadir: '+(headers.indexOf('JumlahMuridHadir')+1)+'. Data absensi lama tetap dipertahankan.';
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
