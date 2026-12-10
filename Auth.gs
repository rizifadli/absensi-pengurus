function hex_(bytes){return bytes.map(b=>(b<0?b+256:b).toString(16).padStart(2,'0')).join('');}
function hashPassword_(password,salt){let value=String(password)+String(salt);for(let i=0;i<12000;i++){value=hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8));}return value;}
function tokenHash_(token){return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(token),Utilities.Charset.UTF_8));}
function adminUsername_(){return 'pimpinan';}
function adminPassword_(){return ''; }
function publicUser_(u){return {userId:u.UserID,nama:u.Nama,username:String(u.Username||''),role:u.Role,noHp:u.NoHP||'',status:u.Status};}
// Kompatibilitas akun lama: utamakan kolom Password yang sudah ada di sheet.
// Jika Password kosong, gunakan PasswordHash + PasswordSalt untuk akun yang dibuat sistem baru.
function verifyStoredPassword_(u,password){
  const stored=String(u.Password===undefined||u.Password===null?'':u.Password);

  // Akun PIMPINAN wajib memakai Username dan Password langsung dari sheet Users.
  // Tidak membaca PasswordHash maupun PasswordSalt untuk role PIMPINAN.
  if(String(u.Role||'').toUpperCase()==='PIMPINAN'){
    return stored!=='' && String(password)===stored;
  }

  // Role selain PIMPINAN tetap kompatibel dengan password lama atau hash sistem.
  if(stored!=='') return String(password)===stored;
  return !!(u.PasswordHash&&u.PasswordSalt)&&hashPassword_(password,u.PasswordSalt)===String(u.PasswordHash);
}
function login_(p){
  const username=String(p.username||'').trim().toLowerCase();
  const password=String(p.password||'');
  if(!username||!password)throw new Error('Username dan password wajib diisi.');
  const u=rows_('Users').find(x=>String(x.Username||'').trim().toLowerCase()===username);
  if(!u||u.Status!=='AKTIF'||!verifyStoredPassword_(u,password)){
    throw new Error('Username atau password salah, atau akun tidak aktif.');
  }
  const token=Utilities.getUuid()+Utilities.getUuid(),created=now_(),expires=new Date(created.getTime()+APP.SESSION_HOURS*3600000);
  append_('Sessions',{SessionID:id_(),UserID:u.UserID,TokenHash:tokenHash_(token),CreatedAt:created,ExpiresAt:expires,Status:'AKTIF'});
  log_(u.UserID,'LOGIN','Login berhasil');
  return {token,user:publicUser_(u),expiresAt:expires.toISOString()};
}
function requireUser_(token){if(!token)throw new Error('Sesi berakhir. Silakan login kembali.');const hash=tokenHash_(token),s=rows_('Sessions').find(x=>x.TokenHash===hash&&x.Status==='AKTIF'&&new Date(x.ExpiresAt)>now_());if(!s)throw new Error('Sesi tidak valid atau sudah berakhir.');const u=rows_('Users').find(x=>x.UserID===s.UserID&&x.Status==='AKTIF');if(!u)throw new Error('Akun tidak aktif.');return u;}
function requireRole_(u,role){if(u.Role!==role)throw new Error('Anda tidak memiliki hak akses untuk tindakan ini.');}
function logout_(u,token){const hash=tokenHash_(token),sh=db_().getSheetByName('Sessions'),v=sh.getDataRange().getValues();for(let i=1;i<v.length;i++)if(v[i][2]===hash){sh.getRange(i+1,6).setValue('DICABUT');invalidateRows_('Sessions');break;}log_(u.UserID,'LOGOUT','Logout');return true;}
function changePassword_(u,p){
  const current=String(p.currentPassword||''),next=String(p.newPassword||'');
  if(!current||next.length<8)throw new Error('Password baru minimal 8 karakter.');
  const me=rows_('Users').find(x=>x.UserID===u.UserID);
  if(!me||!verifyStoredPassword_(me,current))throw new Error('Password saat ini tidak sesuai.');
  let passwordChanges;
  if(String(me.Role||'').toUpperCase()==='PIMPINAN'){
    // Password PIMPINAN disimpan langsung di kolom Password pada Google Sheets.
    passwordChanges={Password:next,PasswordHash:'',PasswordSalt:'',UpdatedAt:now_()};
  }else{
    const salt=id_();
    passwordChanges={Password:'',PasswordSalt:salt,PasswordHash:hashPassword_(next,salt),UpdatedAt:now_()};
  }
  if(!updateById_('Users','UserID',u.UserID,passwordChanges))throw new Error('Akun tidak ditemukan.');
  log_(u.UserID,'UBAH_PASSWORD','Pengguna mengubah password');
  return true;
}
function changeUsername_(u,p){
const username=String(p.username||'').trim().toLowerCase();
if(!/^[a-z0-9._-]{4,30}$/.test(username))throw new Error('Username 4–30 karakter; gunakan huruf, angka, titik, garis bawah, atau minus.');
if(rows_('Users').some(x=>String(x.Username).toLowerCase()===username&&x.UserID!==u.UserID))throw new Error('Username sudah digunakan.');
if(!updateById_('Users','UserID',u.UserID,{Username:username,UpdatedAt:now_()}))throw new Error('Profil akun tidak ditemukan.');
log_(u.UserID,'UBAH_USERNAME',username);return true;
}
function createUser_(u,p){requireRole_(u,'PIMPINAN');const nama=String(p.nama||'').trim(),username=String(p.username||'').trim().toLowerCase(),password=String(p.password||'');if(!nama||!/^[a-z0-9._-]{4,30}$/.test(username)||password.length<8)throw new Error('Nama wajib diisi, username 4–30 karakter, password minimal 8 karakter.');if(rows_('Users').some(x=>String(x.Username).toLowerCase()===username))throw new Error('Username sudah digunakan.');const salt=id_();append_('Users',{UserID:id_(),Nama:nama,Username:username,PasswordHash:hashPassword_(password,salt),PasswordSalt:salt,Role:'USTADZ',NoHP:String(p.noHp||''),Status:'AKTIF',CreatedAt:now_(),UpdatedAt:now_()});log_(u.UserID,'BUAT_AKUN',username);return true;}
function listUsers_(u){requireRole_(u,'PIMPINAN');return rows_('Users').map(publicUser_);}
function editUser_(u,p){requireRole_(u,'PIMPINAN');const target=rows_('Users').find(x=>x.UserID===p.userId&&x.Role==='USTADZ');if(!target)throw new Error('Akun tidak ditemukan.');const changes={UpdatedAt:now_()};if(p.nama!==undefined)changes.Nama=String(p.nama).trim();if(p.noHp!==undefined)changes.NoHP=String(p.noHp);if(p.status!==undefined)changes.Status=p.status==='NONAKTIF'?'NONAKTIF':'AKTIF';if(p.username!==undefined){const n=String(p.username).trim().toLowerCase();if(!/^[a-z0-9._-]{4,30}$/.test(n))throw new Error('Username 4–30 karakter tidak valid.');if(rows_('Users').some(x=>String(x.Username).toLowerCase()===n&&x.UserID!==target.UserID))throw new Error('Username sudah digunakan.');changes.Username=n;}updateById_('Users','UserID',target.UserID,changes);log_(u.UserID,'UBAH_AKUN',target.Username);return true;}
function resetUserPassword_(u,p){requireRole_(u,'PIMPINAN');const target=rows_('Users').find(x=>x.UserID===p.userId&&x.Role==='USTADZ');if(!target)throw new Error('Akun tidak ditemukan.');const pass=String(p.password||'');if(pass.length<8)throw new Error('Password minimal 8 karakter.');const salt=id_();updateById_('Users','UserID',target.UserID,{PasswordSalt:salt,PasswordHash:hashPassword_(pass,salt),UpdatedAt:now_()});log_(u.UserID,'RESET_PASSWORD',target.Username);return true;}
