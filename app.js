const STORE_PREFIX='aluzlah_v2_';
function readStore(k,fallback=null){try{const raw=localStorage.getItem(STORE_PREFIX+k);return raw?JSON.parse(raw):fallback;}catch{return fallback;}}
function writeStore(k,v){try{if(v===null||v===undefined)localStorage.removeItem(STORE_PREFIX+k);else localStorage.setItem(STORE_PREFIX+k,JSON.stringify(v));}catch{}}
function clearAppStorage(){try{Object.keys(localStorage).forEach(k=>{if(k.startsWith(STORE_PREFIX))localStorage.removeItem(k);});}catch{}}

const state={
  token:localStorage.getItem('aluzlah_token')||'',
  user:readStore('user',null),
  tab:'monitor',
  adminTimer:null,
  ustadzTimer:null,
  camera:null,
  stream:null,
  adminDashboard:readStore('adminDashboard',null),
  adminRequest:null,
  apiCache:new Map(),
  apiPending:new Map(),
  photoCache:new Map(),
  photoPending:new Map(),
  usersData:readStore('usersData',null),
  schedulesListData:readStore('schedulesListData',null),
  settingsData:readStore('settingsData',null),
  scheduleData:readStore('scheduleData',null),
  historyData:readStore('historyData',null),
  historyUpdatedAt:0,
  brandLogo:localStorage.getItem(STORE_PREFIX+'brandLogo')||'',
  brandLogoLoaded:false
};

const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function api(action,data={},options={}){
  const cacheTtl={me:45000,listUsers:30000,listSchedules:30000,todaySchedule:15000,getSettings:45000,history:15000,adminDashboard:10000,branding:600000};
  const cacheable=new Set(Object.keys(cacheTtl));
  const readOnly=new Set([...cacheable,'photo']);
  const key=action+':'+JSON.stringify({token:state.token,...data});
  if(cacheable.has(action)&&!options.fresh){
    const cached=state.apiCache.get(key);
    if(cached&&Date.now()-cached.at<cacheTtl[action])return cached.value;
    if(state.apiPending.has(key))return state.apiPending.get(key);
  }
  const request=(async()=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),28000);
    try{
      const r=await fetch('/api/proxy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:state.token,...data}),signal:controller.signal,cache:'no-store'});
      let j;try{j=await r.json()}catch{throw new Error('Server memberikan respons yang tidak dapat dibaca.');}
      if(!r.ok||!j.ok)throw new Error(j.message||`Permintaan gagal (HTTP ${r.status}).`);
      if(cacheable.has(action))state.apiCache.set(key,{at:Date.now(),value:j.data});
      else if(!readOnly.has(action))state.apiCache.clear();
      return j.data;
    }catch(e){if(e.name==='AbortError')throw new Error('Server terlalu lama merespons. Periksa koneksi dan coba kembali.');throw e;}
    finally{clearTimeout(timer);state.apiPending.delete(key);}
  })();
  if(cacheable.has(action)&&!options.fresh)state.apiPending.set(key,request);
  return request;
}

function toast(msg,error=false){const t=$('#toast');t.textContent=msg;t.className='toast show'+(error?' error':'');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.className='toast',3500)}
function setBusy(btn,busy,label){if(!btn)return;btn.disabled=busy;if(busy){btn.dataset.old=btn.textContent;btn.textContent=label||'Memproses...'}else btn.textContent=btn.dataset.old||btn.textContent;}
function initials(n){return String(n||'AU').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}
function formatScheduleTime(value){const raw=String(value??'').trim();if(!raw)return '--:--';const m=raw.match(/(?:T|^)(\d{2}):(\d{2})(?::\d{2})?/);return m?`${m[1]}:${m[2]}`:raw;}
function brandMark(){return `<div class="brand-mark">${state.brandLogo?`<img class="brand-logo-img" alt="Logo Al-Uzlah" src="${state.brandLogo}">`:'<span class="brand-fallback">AU</span>'}</div>`}
function applyBrandLogo(dataUrl){
  state.brandLogo=dataUrl||'';
  try{if(state.brandLogo)localStorage.setItem(STORE_PREFIX+'brandLogo',state.brandLogo);else localStorage.removeItem(STORE_PREFIX+'brandLogo');}catch{}
  document.querySelectorAll('.brand-mark').forEach(el=>{el.innerHTML=state.brandLogo?`<img class="brand-logo-img" alt="Logo Al-Uzlah" src="${state.brandLogo}">`:'<span class="brand-fallback">AU</span>'});
  const preview=$('#logoPreview');
  if(preview){if(state.brandLogo){preview.src=state.brandLogo;preview.hidden=false}else{preview.removeAttribute('src');preview.hidden=true}}
}
async function loadBrandLogo(){
  if(state.brandLogoLoaded)return;
  state.brandLogoLoaded=true;
  try{const d=await api('branding');if(d&&typeof d.logoDataUrl==='string'&&d.logoDataUrl!==state.brandLogo)applyBrandLogo(d.logoDataUrl);}
  catch(e){state.brandLogoLoaded=false;console.warn('Logo belum dapat dimuat:',e.message)}
}
function header(){return `<header class="topbar"><div class="brand">${brandMark()}<div>Al-Uzlah<small>Portal Absensi Ustadz/Ustadzah</small></div></div><div class="top-actions"><div class="user-chip"><div class="avatar">${initials(state.user?.nama)}</div><span>${esc(state.user?.nama||'')}</span></div><button class="btn" id="logoutBtn">Keluar</button></div></header>`}
function loginView(){clearInterval(state.adminTimer);$('#app').innerHTML=`<main class="login-page"><section class="login-visual"><div class="visual-copy"><div class="eyebrow">PONDOK PESANTREN AL-UZLAH</div><h1>Disiplin dalam<br>ibadah & amanah.</h1><p>Sistem informasi kehadiran ustadz untuk mendukung kegiatan pondok yang tertib, transparan, dan terukur.</p></div></section><section class="login-side"><form class="login-box" id="loginForm"><div class="brand">${brandMark()}<div>AL-UZLAH<small>Portal Absensi Ustadz/Ustadzah</small></div></div><h2>Selamat datang</h2><p>Masuk untuk melanjutkan ke portal absensi.</p><div class="form-field"><label>Username</label><input id="username" autocomplete="username" placeholder="Masukkan username" required></div><div class="form-field"><label>Password</label><input id="password" type="password" autocomplete="current-password" placeholder="Masukkan password" required></div><button class="btn primary" type="submit">Masuk ke sistem&nbsp; →</button><div class="hint">Akun dibuat dan dikelola oleh pimpinan pondok. Tidak tersedia pendaftaran mandiri.</div></form></section></main>`;$('#loginForm').addEventListener('submit',doLogin);loadBrandLogo()}
async function doLogin(e){
  e.preventDefault();
  const b=e.submitter;
  setBusy(b,true,'Memeriksa...');
  try{
    const d=await api('login',{username:$('#username').value,password:$('#password').value});
    state.token=d.token;
    state.user=d.user;
    localStorage.setItem('aluzlah_token',d.token);
    localStorage.setItem('aluzlah_token_exp',String(Date.now()+30*24*3600*1000));
    writeStore('user',d.user);
    if(d.user?.role==='PIMPINAN'){
      const todayKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const homePromise=renderHome();
      api('adminDashboard',{date:todayKey},{fresh:true}).then(dash=>{
        state.adminDashboard=dash;
        writeStore('adminDashboard',dash);
        if(state.tab==='monitor'&&state.user?.role==='PIMPINAN')renderAdminMonitor();
      }).catch(()=>{});
      await homePromise;
    }else{
      await renderHome();
    }
  }catch(x){toast(x.message,true)}
  finally{setBusy(b,false)}
}
function shell(content){$('#app').innerHTML=header()+content+`<div class="footer">© ${new Date().getFullYear()} Pondok Pesantren Al-Uzlah · Sistem Absensi Internal</div>`;$('#logoutBtn').onclick=logout;loadBrandLogo()}
async function logout(){
  const oldToken=state.token;
  state.token='';state.user=null;state.scheduleData=null;state.adminDashboard=null;state.usersData=null;state.schedulesListData=null;state.settingsData=null;state.historyData=null;
  state.apiCache.clear();state.apiPending.clear();
  localStorage.removeItem('aluzlah_token');
  localStorage.removeItem('aluzlah_token_exp');
  clearAppStorage();
  clearInterval(state.adminTimer);clearInterval(state.ustadzTimer);stopCamera();
  loginView();
  if(oldToken){fetch('/api/proxy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout',token:oldToken})}).catch(()=>{});}
}
async function renderHome(){if(!state.user){loginView();return}if(state.user.role==='PIMPINAN')await renderAdmin();else await renderUstadz()}
function tabBar(items,active){return `<nav class="tabs">${items.map(([id,label])=>`<button class="tab ${id===active?'active':''}" data-tab="${id}">${label}</button>`).join('')}</nav>`}
function bindTabs(fn){document.querySelectorAll('[data-tab]').forEach(b=>{b.onclick=e=>{e.preventDefault();if(b.dataset.tab!==state.tab)fn(b.dataset.tab)}})}
function prefetchAdminData(){
  api('listUsers').then(u=>{state.usersData=u;writeStore('usersData',u);}).catch(()=>{});
  api('listSchedules').then(s=>{state.schedulesListData=s;writeStore('schedulesListData',s);}).catch(()=>{});
  api('getSettings').then(s=>{state.settingsData=s;writeStore('settingsData',s);}).catch(()=>{});
}
async function renderAdmin(tab=state.tab){
  state.tab=tab;
  clearInterval(state.adminTimer);
  const todayKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const hasCachedMonitor=(tab==='monitor'&&state.adminDashboard&&state.adminDashboard.date===todayKey);
  shell(`<main class="container"><div class="welcome"><div><h1>Panel Pimpinan</h1><div class="muted small">Monitoring kehadiran & manajemen operasional pondok</div></div><div class="clock" id="nowClock">${new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}</div></div><div id="adminContent">${hasCachedMonitor?'':`<div class="loading-inline"><span class="loading-dot"></span> Menyiapkan tampilan...</div>`}</div></main>`);
  if(hasCachedMonitor){
    renderAdminMonitor();
    bindTabs(t=>renderAdmin(t));
    adminMonitor(true,false).catch(()=>{});
  }else{
    await loadAdminTab(tab);
  }
  if(tab==='monitor')state.adminTimer=setInterval(()=>{if(document.visibilityState==='visible'&&state.tab==='monitor')loadAdminTab('monitor',true)},20000);
  prefetchAdminData();
}
async function loadAdminTab(tab,silent=false){bindTabs(t=>renderAdmin(t));try{if(tab==='monitor')await adminMonitor(silent);else if(tab==='users')await adminUsers();else if(tab==='schedules')await adminSchedules();else if(tab==='reports')await adminReports();else if(tab==='settings')await adminSettings();else if(tab==='profile')adminProfile();bindTabs(t=>renderAdmin(t));}catch(e){if(!silent)$('#adminContent').innerHTML=`<div class="panel"><div class="empty">${esc(e.message)}<br><button class="btn" onclick="renderAdmin('${tab}')">Coba lagi</button></div></div>`;else console.warn(e)}}
function adminTabs(active){return tabBar([['monitor','Monitoring Absensi'],['users','Data & Akun Ustadz'],['schedules','Jadwal Kegiatan'],['reports','Laporan'],['settings','Pengaturan'],['profile','Akun Pimpinan']],active)}
async function adminMonitor(silent=false,forceFresh=false){
  const date=$('#filterDate')?.value||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(state.adminRequest){if(silent)return state.adminRequest;}
  if(!forceFresh&&state.adminDashboard&&state.adminDashboard.date===date&&$('#adminContent')&&!$('#adminRows'))renderAdminMonitor();
  const request=api('adminDashboard',{date},{fresh:forceFresh}); state.adminRequest=request;
  try{
    const d=await request;
    if(state.tab!=='monitor'||state.adminRequest!==request)return;
    state.adminDashboard=d;
    writeStore('adminDashboard',d);
    renderAdminMonitor();
  }
  catch(e){if(!silent)throw e;console.warn('Pembaruan monitoring gagal:',e.message);}
  finally{if(state.adminRequest===request)state.adminRequest=null;}
}
function adminRowsHtml(){
  const d=state.adminDashboard;if(!d)return '';
  const filter=($('#searchName')?.value||'').trim().toLowerCase(),status=$('#filterStatus')?.value||'',schedule=$('#filterSchedule')?.value||'';
  const list=d.rows.filter(x=>(!filter||String(x.namaUstadz).toLowerCase().includes(filter))&&(!status||x.statusMasuk===status)&&(!schedule||x.namaJadwal===schedule));
  return list.map(x=>{const label=({HADIR:'Hadir',IZIN:'Izin',SAKIT:'Sakit',BELUM_ABSEN:'Belum Absen'})[x.statusMasuk]||x.statusMasuk;const cls=({HADIR:'ok',IZIN:'info',SAKIT:'bad',BELUM_ABSEN:'bad'})[x.statusMasuk]||'';return `<tr><td><b>${esc(x.namaUstadz)}</b></td><td>${esc(x.namaJadwal)}</td><td>${esc(x.kelas||'-')}</td><td>${x.jumlahMuridHadir??'-'}</td><td>${esc(x.jamMasuk)}</td><td><span class="pill ${cls}">${esc(label)}</span></td><td>${x.fotoAda?`<button class="btn soft" data-photo="${esc(x.absensiId)}">Lihat foto</button>`:'-'}</td><td>${esc(x.keterangan||'-')}</td></tr>`}).join('')||'<tr><td colspan="8" class="empty">Tidak ada data sesuai filter.</td></tr>';
}
function renderAdminMonitor(){
  const d=state.adminDashboard;if(!d||!$('#adminContent'))return;
  const status=$('#filterStatus')?.value||'',schedule=$('#filterSchedule')?.value||'';
  const html=`${adminTabs('monitor')}<div class="stats"><div class="stat"><div class="stat-label">Total Ustadz Aktif</div><div class="stat-value">${d.totalUstadz}</div></div><div class="stat green"><div class="stat-label">Hadir</div><div class="stat-value">${d.hadir}</div></div><div class="stat"><div class="stat-label">Izin</div><div class="stat-value">${d.izin||0}</div></div><div class="stat"><div class="stat-label">Sakit</div><div class="stat-value">${d.sakit||0}</div></div><div class="stat red"><div class="stat-label">Belum Absen</div><div class="stat-value">${d.belumAbsen}</div></div></div><section class="panel"><div class="panel-head"><div><h2>Monitoring Kehadiran</h2><p>Tanggal ${esc(d.date)} · Pembaruan otomatis setiap 20 detik</p></div><span class="pill ok">● Terhubung</span></div><div class="toolbar"><input class="field" id="filterDate" type="date" value="${esc(d.date)}"><select id="filterSchedule"><option value="">Semua Jadwal</option>${d.schedules.map(s=>`<option ${s.NamaJadwal===schedule?'selected':''}>${esc(s.NamaJadwal)}</option>`).join('')}</select><select id="filterStatus"><option value="">Semua Status</option><option value="HADIR" ${status==='HADIR'?'selected':''}>Hadir</option><option value="IZIN" ${status==='IZIN'?'selected':''}>Izin</option><option value="SAKIT" ${status==='SAKIT'?'selected':''}>Sakit</option><option value="BELUM_ABSEN" ${status==='BELUM_ABSEN'?'selected':''}>Belum Absen</option></select><input class="field" id="searchName" placeholder="Cari nama ustadz..." value="${esc($('#searchName')?.value||'')}"><button class="btn" id="refreshAdmin">↻ Segarkan</button></div><div class="table-wrap"><table><thead><tr><th>Nama Ustadz</th><th>Jadwal</th><th>Kelas</th><th>Murid Hadir</th><th>Masuk</th><th>Status</th><th>Bukti Selfie</th><th>Keterangan</th></tr></thead><tbody id="adminRows">${adminRowsHtml()}</tbody></table></div><p class="small muted" style="margin-top:12px">Pembaruan terakhir: ${new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'})}</p></section>`;
  $('#adminContent').innerHTML=html;
  $('#filterDate').onchange=()=>adminMonitor();
  $('#filterSchedule').onchange=()=>{$('#adminRows').innerHTML=adminRowsHtml()};
  $('#filterStatus').onchange=()=>{$('#adminRows').innerHTML=adminRowsHtml()};
  $('#searchName').oninput=()=>{$('#adminRows').innerHTML=adminRowsHtml()};
  $('#refreshAdmin').onclick=()=>adminMonitor(false,true);
  $('#adminRows').onclick=e=>{const b=e.target.closest('[data-photo]');if(b)showPhoto(b.dataset.photo)};
}
async function showPhoto(id){
  const cached=state.photoCache.get(id);
  modal(`<div class="modal-head"><h2>Bukti Selfie Absensi</h2><button class="close" onclick="closeModal()">×</button></div><div id="photoLoading" class="loading-inline">${cached?'<img class="admin-photo-preview" src="'+cached+'" alt="Bukti selfie ustadz">':'<span class="loading-dot"></span> Memuat foto dari penyimpanan...'} </div><div class="modal-actions"><button class="btn" onclick="closeModal()">Tutup</button></div>`);
  if(cached)return;
  try{let pending=state.photoPending.get(id);if(!pending){pending=api('photo',{absensiId:id},{fresh:true});state.photoPending.set(id,pending);}const src=await pending;state.photoCache.set(id,src);const slot=$('#photoLoading');if(slot)slot.innerHTML=`<img class="admin-photo-preview" src="${src}" alt="Bukti selfie ustadz">`;}catch(e){const slot=$('#photoLoading');if(slot)slot.textContent=e.message;toast(e.message,true);}finally{state.photoPending.delete(id);}
}
function renderAdminUsersView(users){
  if(!$('#adminContent')||state.tab!=='users')return;
  $('#adminContent').innerHTML=`${adminTabs('users')}<section class="panel"><div class="panel-head"><div><h2>Manajemen Akun Ustadz</h2><p>Kelola akun, username, status, dan reset password.</p></div><button class="btn primary" id="addUser">＋ Tambah Akun</button></div><div class="table-wrap"><table><thead><tr><th>Nama Ustadz</th><th>Username</th><th>No. HP</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${users.filter(u=>u.role==='USTADZ').map(u=>`<tr><td><b>${esc(u.nama)}</b></td><td>${esc(u.username)}</td><td>${esc(u.noHp||'-')}</td><td><span class="pill ${u.status==='AKTIF'?'ok':'bad'}">${u.status}</span></td><td><div class="actions"><button class="btn" data-edit="${u.userId}">Edit</button><button class="btn" data-reset="${u.userId}">Reset Sandi</button><button class="btn ${u.status==='AKTIF'?'danger':'soft'}" data-toggle="${u.userId}" data-status="${u.status}">${u.status==='AKTIF'?'Nonaktifkan':'Aktifkan'}</button></div></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Belum ada akun ustadz.</td></tr>'}</tbody></table></div></section>`;
  bindTabs(t=>renderAdmin(t));
  $('#addUser').onclick=()=>userModal();
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>userModal(users.find(u=>u.userId===b.dataset.edit)));
  document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>resetModal(b.dataset.reset));
  document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>toggleUser(b.dataset.toggle,b.dataset.status));
}
async function adminUsers(){
  if(Array.isArray(state.usersData))renderAdminUsersView(state.usersData);
  const users=await api('listUsers',{},{fresh:Array.isArray(state.usersData)});
  state.usersData=users;
  writeStore('usersData',users);
  renderAdminUsersView(users);
}
function userModal(u=null){modal(`<div class="modal-head"><h2>${u?'Edit Akun':'Tambah Akun Ustadz'}</h2><button class="close" onclick="closeModal()">×</button></div><form id="userForm"><div class="form-grid"><div class="form-field"><label>Nama Lengkap</label><input name="nama" required value="${esc(u?.nama||'')}"></div><div class="form-field"><label>Username</label><input name="username" required minlength="4" value="${esc(u?.username||'')}"></div><div class="form-field"><label>Nomor HP (opsional)</label><input name="noHp" value="${esc(u?.noHp||'')}"></div>${u?'':`<div class="form-field"><label>Password Awal (min. 8 karakter)</label><input name="password" type="password" minlength="8" required></div>`}</div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Batal</button><button class="btn primary">Simpan</button></div></form>`);$('#userForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),p=Object.fromEntries(f);try{if(u)await api('editUser',{userId:u.userId,...p});else await api('createUser',p);state.usersData=null;writeStore('usersData',null);closeModal();toast('Data akun berhasil disimpan.');adminUsers()}catch(x){toast(x.message,true)}}}
function resetModal(id){modal(`<div class="modal-head"><h2>Reset Password Ustadz</h2><button class="close" onclick="closeModal()">×</button></div><form id="resetForm"><div class="form-field"><label>Password Baru (min. 8 karakter)</label><input name="password" type="password" minlength="8" required></div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Batal</button><button class="btn primary">Reset Password</button></div></form>`);$('#resetForm').onsubmit=async e=>{e.preventDefault();try{await api('resetUserPassword',{userId:id,password:new FormData(e.target).get('password')});closeModal();toast('Password berhasil direset.')}catch(x){toast(x.message,true)}}}
async function toggleUser(id,status){if(!confirm('Ubah status akun ini?'))return;try{await api('editUser',{userId:id,status:status==='AKTIF'?'NONAKTIF':'AKTIF'});state.usersData=null;writeStore('usersData',null);toast('Status akun diperbarui.');adminUsers()}catch(e){toast(e.message,true)}}
function renderAdminSchedulesView(schedules){
  if(!$('#adminContent')||state.tab!=='schedules')return;
  $('#adminContent').innerHTML=`${adminTabs('schedules')}<section class="panel"><div class="panel-head"><div><h2>Pengaturan Jadwal Kegiatan</h2><p>Setiap jadwal otomatis berlaku untuk seluruh ustadz aktif.</p></div><button class="btn primary" id="newSchedule">＋ Tambah Jadwal</button></div><div class="inline-note" style="margin-bottom:14px">Tidak perlu menambahkan petugas satu per satu. Semua akun ustadz aktif langsung mendapatkan seluruh jadwal yang aktif.</div><div class="table-wrap"><table><thead><tr><th>Nama Jadwal</th><th>Jam</th><th>Hari Aktif</th><th>Status</th><th>Peserta</th><th>Aksi</th></tr></thead><tbody>${schedules.map(s=>`<tr><td><b>${esc(s.NamaJadwal)}</b></td><td>${esc(formatScheduleTime(s.JamMulai))}–${esc(formatScheduleTime(s.JamSelesai))}</td><td>${esc(s.HariAktif||'1,2,3,4,5,6,7')}</td><td><span class="pill ${s.Status==='AKTIF'?'ok':'bad'}">${s.Status}</span></td><td>${s.Status==='AKTIF'?(s.petugas?.length||0)+' ustadz':'-'}</td><td><button class="btn" data-sedit="${esc(s.JadwalID)}">Edit</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Belum ada jadwal. Tambahkan jadwal pertama.</td></tr>'}</tbody></table></div></section>`;
  bindTabs(t=>renderAdmin(t));
  $('#newSchedule').onclick=()=>scheduleModal();
  document.querySelectorAll('[data-sedit]').forEach(b=>b.onclick=()=>scheduleModal(schedules.find(x=>x.JadwalID===b.dataset.sedit)));
}
async function adminSchedules(){
  if(Array.isArray(state.schedulesListData))renderAdminSchedulesView(state.schedulesListData);
  const schedules=await api('listSchedules',{},{fresh:Array.isArray(state.schedulesListData)});
  state.schedulesListData=schedules;
  writeStore('schedulesListData',schedules);
  renderAdminSchedulesView(schedules);
}
function scheduleModal(s=null){modal(`<div class="modal-head"><h2>${s?'Edit Jadwal':'Tambah Jadwal'}</h2><button class="close" onclick="closeModal()">×</button></div><form id="scheduleForm"><div class="form-grid"><div class="form-field"><label>Nama Jadwal</label><input name="namaJadwal" required value="${esc(s?.NamaJadwal||'')}"></div><div class="form-field"><label>Jam Mulai</label><input name="jamMulai" type="time" required value="${esc(formatScheduleTime(s?.JamMulai||'05:00'))}"></div><div class="form-field"><label>Jam Selesai</label><input name="jamSelesai" type="time" required value="${esc(formatScheduleTime(s?.JamSelesai||'06:00'))}"></div><div class="form-field"><label>Hari Aktif (1 Senin – 7 Minggu)</label><input name="hariAktif" value="${esc(s?.HariAktif||'1,2,3,4,5,6,7')}"></div><div class="form-field"><label>Status</label><select name="status"><option value="AKTIF">Aktif</option><option value="NONAKTIF" ${s?.Status==='NONAKTIF'?'selected':''}>Nonaktif</option></select></div></div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Batal</button><button class="btn primary">Simpan Jadwal</button></div></form>`);$('#scheduleForm').onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));p.toleransi=0;if(s)p.jadwalId=s.JadwalID;try{await api('saveSchedule',p);state.schedulesListData=null;writeStore('schedulesListData',null);closeModal();toast('Jadwal berhasil disimpan.');adminSchedules()}catch(x){toast(x.message,true)}}}
function assignModal(jadwalId,users){const active=users.filter(u=>u.role==='USTADZ'&&u.status==='AKTIF');modal(`<div class="modal-head"><h2>Tambah Petugas</h2><button class="close" onclick="closeModal()">×</button></div><form id="assignForm"><div class="form-field"><label>Ustadz</label><select name="userId" required>${active.map(u=>`<option value="${u.userId}">${esc(u.nama)} (@${esc(u.username)})</option>`).join('')}</select></div><div class="form-grid" style="margin-top:12px"><div class="form-field"><label>Tanggal Mulai</label><input type="date" name="tanggalMulai" value="${new Date().toISOString().slice(0,10)}" required></div><div class="form-field"><label>Tanggal Selesai (opsional)</label><input type="date" name="tanggalSelesai"></div></div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Batal</button><button class="btn primary">Simpan Penugasan</button></div></form>`);$('#assignForm').onsubmit=async e=>{e.preventDefault();try{await api('assignStaff',{jadwalId,...Object.fromEntries(new FormData(e.target))});closeModal();toast('Penugasan berhasil ditambahkan.');adminSchedules()}catch(x){toast(x.message,true)}}}
function renderAdminReportsView(users){
  if(!$('#adminContent')||state.tab!=='reports')return;
  $('#adminContent').innerHTML=`${adminTabs('reports')}<section class="panel"><div class="panel-head"><div><h2>Laporan Kehadiran</h2><p>Filter dan ekspor data kehadiran ustadz dalam format CSV.</p></div><button class="btn primary" id="exportCsv">↓ Ekspor CSV</button></div><div class="toolbar"><input class="field" type="date" id="fromDate"><input class="field" type="date" id="toDate"><select id="reportUser"><option value="">Semua Ustadz</option>${(users||[]).filter(x=>x.role==='USTADZ').map(x=>`<option value="${x.userId}">${esc(x.nama)}</option>`).join('')}</select><select id="reportStatus"><option value="">Semua Status</option><option value="HADIR">Hadir</option><option value="IZIN">Izin</option><option value="SAKIT">Sakit</option></select><button class="btn" id="runReport">Tampilkan</button></div><div id="reportTable" class="empty">Tentukan filter tanggal lalu tekan Tampilkan.</div></section>`;
  bindTabs(t=>renderAdmin(t));
  $('#runReport').onclick=runReport;
  $('#exportCsv').onclick=exportCsv;
}
async function adminReports(){
  if(Array.isArray(state.usersData)){
    renderAdminReportsView(state.usersData);
    api('listUsers',{},{fresh:true}).then(u=>{state.usersData=u;writeStore('usersData',u);}).catch(()=>{});
    return;
  }
  renderAdminReportsView([]);
  const users=await api('listUsers');
  state.usersData=users;
  writeStore('usersData',users);
  renderAdminReportsView(users);
}
async function reportParams(){return {from:$('#fromDate').value,to:$('#toDate').value,userId:$('#reportUser').value,status:$('#reportStatus').value}}
async function runReport(){try{const data=await api('history',await reportParams());$('#reportTable').innerHTML=`<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Ustadz</th><th>Jadwal</th><th>Kelas</th><th>Murid Hadir</th><th>Masuk</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>${data.map(a=>`<tr><td>${esc(a.Tanggal)}</td><td>${esc(a.namaUstadz)}</td><td>${esc(a.namaJadwal)}</td><td>${esc(a.Kelas||'-')}</td><td>${a.JumlahMuridHadir??'-'}</td><td>${a.JamMasuk?new Date(a.JamMasuk).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'}):'-'}</td><td>${esc(a.StatusMasuk==='TERLAMBAT'?'HADIR':a.StatusMasuk)}</td><td>${esc(a.Keterangan||'-')}</td></tr>`).join('')||'<tr><td colspan="8" class="empty">Tidak ada data.</td></tr>'}</tbody></table></div>`}catch(e){toast(e.message,true)}}
async function exportCsv(){try{const csv=await api('exportCsv',await reportParams()),blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='laporan-absensi-aluzlah.csv';a.click();URL.revokeObjectURL(url);toast('Laporan berhasil diekspor.')}catch(e){toast(e.message,true)}}

function adminProfile(){const u=state.user;$('#adminContent').innerHTML=`${adminTabs('profile')}<section class="panel"><div class="profile-grid"><div><h2>Akun Pimpinan</h2><div class="small muted" style="margin:8px 0 18px">Perbarui username untuk akun pimpinan.</div><form id="leaderUsername"><div class="form-field"><label>Username</label><input name="username" value="${esc(u.username)}" minlength="4" required></div><button class="btn soft" style="margin-top:12px">Simpan Username</button></form></div><div><h2>Ganti Password</h2><form id="leaderPassword" style="margin-top:18px"><div class="form-field"><label>Password Lama</label><input name="currentPassword" type="password" required></div><div class="form-field" style="margin-top:10px"><label>Password Baru (min. 8 karakter)</label><input name="newPassword" type="password" minlength="8" required></div><div class="form-field" style="margin-top:10px"><label>Konfirmasi Password Baru</label><input name="confirm" type="password" minlength="8" required></div><button class="btn primary" style="margin-top:12px">Simpan Password</button></form></div></div></section>`;$('#leaderUsername').onsubmit=async e=>{e.preventDefault();const username=new FormData(e.target).get('username');try{await api('changeUsername',{username});state.user.username=username;writeStore('user',state.user);toast('Username pimpinan diperbarui.');adminProfile()}catch(x){toast(x.message,true)}};$('#leaderPassword').onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));if(p.newPassword!==p.confirm)return toast('Konfirmasi password tidak sama.',true);try{await api('changePassword',p);toast('Password pimpinan berhasil diubah.');e.target.reset()}catch(x){toast(x.message,true)}}}
function renderAdminSettingsView(s){
  if(!$('#adminContent')||state.tab!=='settings')return;
  $('#adminContent').innerHTML=`${adminTabs('settings')}<section class="panel"><div class="panel-head"><div><h2>Pengaturan Logo Aplikasi</h2><p>Unggah logo pondok untuk menggantikan kotak hijau AU pada halaman login dan header aplikasi.</p></div></div><div class="logo-settings"><div class="logo-preview-wrap">${brandMark()}<span class="small muted">Pratinjau logo</span></div><form id="logoForm"><div class="form-field"><label>Pilih gambar logo (PNG, JPG, WEBP · maksimal 1 MB)</label><input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp" required></div><div class="modal-actions"><button class="btn primary" id="saveLogoBtn">Simpan Logo</button></div></form></div></section><section class="panel"><div class="panel-head"><div><h2>Pengaturan Lokasi Pondok</h2><p>Lokasi dan radius digunakan untuk validasi absensi GPS di server.</p></div></div><form id="settingsForm"><div class="form-grid"><div class="form-field"><label>Nama Pondok</label><input name="namaPondok" value="${esc(s.namaPondok)}" required></div><div class="form-field"><label>Radius Maksimum (meter)</label><input name="radius" type="number" min="0" max="2000" step="1" value="${esc(s.radius)}" required></div><div class="form-field"><label>Latitude Pondok</label><input name="latitude" type="number" step="any" value="${esc(s.latitude)}" placeholder="Contoh: -6.xxxxxx"></div><div class="form-field"><label>Longitude Pondok</label><input name="longitude" type="number" step="any" value="${esc(s.longitude)}" placeholder="Contoh: 107.xxxxxx"></div><div class="form-field"><label>Akurasi GPS Maksimum (meter)</label><input name="maxAccuracy" type="number" min="5" max="500" value="${esc(s.maxAccuracy)}" required></div></div><div class="inline-note" style="margin-top:14px">Masukkan koordinat titik pondok yang benar. Jangan biarkan koordinat kosong jika absensi GPS akan digunakan. Masukkan 0 untuk menonaktifkan batas jarak (Unlimited). Validasi izin lokasi dan akurasi GPS tetap berlaku.</div><div class="modal-actions"><button class="btn primary">Simpan Pengaturan</button></div></form></section>`;
  bindTabs(t=>renderAdmin(t));
  applyBrandLogo(state.brandLogo);
  $('#logoForm').onsubmit=async e=>{e.preventDefault();const file=$('#logoFile').files[0];if(!file)return toast('Pilih file logo terlebih dahulu.',true);if(!/^image\/(png|jpeg|webp)$/.test(file.type))return toast('Format logo harus PNG, JPG, atau WEBP.',true);if(file.size>1024*1024)return toast('Ukuran logo maksimal 1 MB.',true);const btn=$('#saveLogoBtn');setBusy(btn,true,'Mengunggah...');try{const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('File logo gagal dibaca.'));reader.readAsDataURL(file)});const d=await api('saveLogo',{dataUrl});state.apiCache.clear();state.brandLogoLoaded=true;applyBrandLogo(d.dataUrl||dataUrl);toast('Logo aplikasi berhasil diperbarui.');$('#logoFile').value=''}catch(x){toast(x.message,true)}finally{setBusy(btn,false)}};
  $('#settingsForm').onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));p.radius=Number(p.radius);p.maxAccuracy=Number(p.maxAccuracy);try{await api('saveSettings',p);state.settingsData=null;writeStore('settingsData',null);state.apiCache.clear();toast('Pengaturan lokasi tersimpan.')}catch(x){toast(x.message,true)}};
}
async function adminSettings(){
  if(state.settingsData)renderAdminSettingsView(state.settingsData);
  const s=await api('getSettings',{},{fresh:!!state.settingsData});
  state.settingsData=s;
  writeStore('settingsData',s);
  renderAdminSettingsView(s);
}
function prefetchUstadzData(){
  api('history').then(d=>{state.historyData=Array.isArray(d)?d:[];state.historyUpdatedAt=Date.now();writeStore('historyData',state.historyData);}).catch(()=>{});
}
async function renderUstadz(tab='home'){
  state.tab=tab;
  clearInterval(state.adminTimer);
  clearInterval(state.ustadzTimer);
  shell(`<main class="container"><div class="welcome"><div><h1>Assalamu'alaikum, ${esc(state.user.nama)}</h1><div class="muted small">Portal Absensi Ustadz/Ustadzah · Pondok Pesantren Al-Uzlah</div></div><div class="clock" id="liveClock">${new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'})}</div></div><div id="ustadzContent"></div></main>`);
  await loadUstadzTab(tab);
  if(tab==='home')state.ustadzTimer=setInterval(()=>{if(document.visibilityState==='visible'&&state.tab==='home')ustadzHome().catch(e=>console.warn('Pembaruan jadwal gagal:',e.message));},60000);
  setTimeout(prefetchUstadzData,150);
}
async function loadUstadzTab(tab){bindTabs(t=>renderUstadz(t));try{if(tab==='home')await ustadzHome();else if(tab==='history')await ustadzHistory();else if(tab==='profile')ustadzProfile();bindTabs(t=>renderUstadz(t));}catch(e){$('#ustadzContent').innerHTML=`<section class="panel"><div class="empty">${esc(e.message)}<br><button class="btn" onclick="renderUstadz('${tab}')">Coba lagi</button></div></section>`;bindTabs(t=>renderUstadz(t));}}
function ustadzTabs(active){return tabBar([['home','Jadwal & Absensi'],['history','Riwayat Kehadiran'],['profile','Profil & Password']],active)}
async function ustadzHome(){
  if(Array.isArray(state.scheduleData))renderUstadzSchedule(state.scheduleData);
  const list=await api('todaySchedule',{},{fresh:Array.isArray(state.scheduleData)});
  state.scheduleData=list;
  writeStore('scheduleData',list);
  if(state.tab==='home')renderUstadzSchedule(list);
}
function renderUstadzSchedule(list){
  const cards=list.map(s=>{
    const a=s.absensi,doneIn=!!(a&&(a.JamMasuk||['HADIR','TERLAMBAT','IZIN','SAKIT'].includes(String(a.StatusMasuk||'').toUpperCase()))),doneOut=!!(a&&a.JamPulang);
    const attendanceLabel=doneIn?'Sudah Absen':'Belum Absen';
    const statusDetail=doneIn?(a.StatusMasuk==='IZIN'?'Izin':a.StatusMasuk==='SAKIT'?'Sakit':'Hadir'):'';
    return `<div class="schedule-card"><div class="panel-head"><div><h3>${esc(s.NamaJadwal)}</h3><div class="small muted">${esc(formatScheduleTime(s.JamMulai))} – ${esc(formatScheduleTime(s.JamSelesai))} WIB</div></div><span class="pill ${doneIn?'ok':'info'}">${attendanceLabel}</span></div><div class="small muted" style="margin-bottom:12px">Berlaku untuk seluruh ustadz aktif · Tanggal sesi: ${esc(s.sessionDate)}</div>${doneIn?`<div class="inline-note" style="margin-bottom:12px">Status: <b>${statusDetail}</b>${a.Kelas?`<br>Kelas: <b>${esc(a.Kelas)}</b> · Murid hadir: <b>${a.JumlahMuridHadir??'-'}</b>`:''}${a.Keterangan?`<br>Keterangan: ${esc(a.Keterangan)}`:''}</div>`:''}<div class="actions">${!doneIn?`<button class="btn primary" data-in="${esc(s.JadwalID)}">✓ Hadir</button><button class="btn soft" data-status="${esc(s.JadwalID)}" data-value="IZIN">Izin</button><button class="btn soft" data-status="${esc(s.JadwalID)}" data-value="SAKIT">Sakit</button>`:(['IZIN','SAKIT'].includes(a?.StatusMasuk)?`<div class="inline-note"><b>${statusDetail}</b>${a.Keterangan?` · ${esc(a.Keterangan)}`:''}</div>`:!doneOut?`<button class="btn soft" data-out="${esc(s.JadwalID)}">Absen Pulang</button>`:`<span class="small muted">Absensi telah tercatat</span>`)}</div></div>`;
  }).join('');
  const today=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
  const target=$('#ustadzContent');if(!target)return;
  target.innerHTML=`${ustadzTabs('home')}<div class="panel"><div class="panel-head"><div><h2>Jadwal Hari Ini</h2><p>${today}</p></div><span class="pill ok">${list.length} jadwal aktif</span></div><div class="schedule-grid">${cards||'<div class="empty" style="grid-column:1/-1">Belum ada jadwal aktif. Silakan hubungi pimpinan pondok.</div>'}</div></div><div class="inline-note">Hadir, Izin, dan Sakit wajib menggunakan selfie. Keterangan bersifat opsional dan tersedia tepat di bawah pratinjau selfie. GPS divalidasi untuk Hadir dan Pulang.</div>`;
  bindTabs(t=>renderUstadz(t));
  document.querySelectorAll('[data-in]').forEach(b=>b.onclick=()=>attendanceModal(b.dataset.in,'MASUK'));
  document.querySelectorAll('[data-out]').forEach(b=>b.onclick=()=>attendanceModal(b.dataset.out,'PULANG'));
  document.querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>attendanceStatusModal(b.dataset.status,b.dataset.value));
}
async function attendanceStatusModal(jadwalId,status){
  return openSelfieAttendance(jadwalId,status);
}
async function attendanceModal(jadwalId,kind){
  if(kind==='MASUK')return openSelfieAttendance(jadwalId,'MASUK');
  const title='Absensi Pulang';
  modal(`<div class="modal-head"><h2>${title}</h2><button class="close" onclick="closeModal();stopCamera()">×</button></div><div class="inline-note">Sistem akan mengambil lokasi GPS perangkat dan memvalidasi jarak terhadap titik pondok.</div><div id="gpsStatus" class="small muted" style="margin-top:12px">Lokasi belum diambil.</div><div class="modal-actions"><button class="btn" type="button" onclick="closeModal();stopCamera()">Batal</button><button class="btn primary" id="submitAttendance">Validasi & Kirim Absensi</button></div>`);
  state.camera={jadwalId,kind,photo:null};
  $('#submitAttendance').onclick=submitAttendance;
}
function openSelfieAttendance(jadwalId,kind){
  const label=kind==='MASUK'?'Hadir':kind==='IZIN'?'Izin':'Sakit';
  const isMasuk=kind==='MASUK';
  modal(`<div class="modal-head"><h2>Absensi ${label}</h2><button class="close" onclick="closeModal();stopCamera();state.camera=null">×</button></div>
    ${isMasuk?`<div class="form-grid"><div class="form-field"><label>Kelas yang diampu</label><input id="attendanceClass" maxlength="50" placeholder="Contoh: Kelas 7A" required></div><div class="form-field"><label>Jumlah Murid Hadir</label><input id="attendanceStudentCount" type="number" min="0" max="1000" step="1" placeholder="Contoh: 28" required></div></div>`:''}
    <div class="form-field" style="margin-top:14px"><label>Foto Selfie <span class="required-mark">(wajib)</span></label><video id="cameraVideo" class="camera" autoplay playsinline muted></video><canvas id="photoCanvas" class="hidden"></canvas><img id="photoPreview" class="camera hidden" style="margin-top:8px" alt="Pratinjau selfie"><div class="inline-note" style="margin-top:9px">${isMasuk?'Ambil selfie sebagai bukti kehadiran. GPS juga akan divalidasi saat dikirim.':'Ambil selfie sebagai bukti pengajuan '+label.toLowerCase()+'.'}</div><div class="actions" style="margin-top:10px"><button class="btn" id="startCamera" type="button">Aktifkan Kamera</button><button class="btn soft" id="takePhoto" type="button" disabled>Ambil Selfie</button><button class="btn" id="retakePhoto" type="button" hidden>Ambil Ulang</button></div></div>
    <div class="form-field" style="margin-top:14px"><label>Keterangan (opsional)</label><textarea id="attendanceNote" rows="3" maxlength="500" placeholder="Tuliskan keterangan jika diperlukan"></textarea><small class="muted">Maksimal 500 karakter.</small></div>
    <div id="gpsStatus" class="small muted" style="margin-top:12px">${isMasuk?'Lokasi akan diperiksa setelah selfie siap.':'Tidak memerlukan GPS untuk pengajuan '+label.toLowerCase()+'.'}</div>
    <div class="modal-actions"><button class="btn" type="button" onclick="closeModal();stopCamera();state.camera=null">Batal</button><button class="btn primary" id="submitAttendance" disabled>${isMasuk?'Validasi & Kirim Absensi':'Kirim '+label}</button></div>`);
  state.camera={jadwalId,kind,photo:null};
  $('#startCamera').onclick=startCamera;
  $('#takePhoto').onclick=takePhoto;
  $('#retakePhoto').onclick=retakePhoto;
  $('#submitAttendance').onclick=submitAttendance;
  startCamera();
}
async function startCamera(){
  if(state.stream){const v=$('#cameraVideo');if(v){v.srcObject=state.stream;v.classList.remove('hidden');$('#takePhoto').disabled=false;}return;}
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Browser tidak mendukung kamera atau halaman tidak menggunakan HTTPS.');
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720}},audio:false});
    const video=$('#cameraVideo');if(!video){stream.getTracks().forEach(t=>t.stop());return;}
    state.stream=stream;video.srcObject=stream;await video.play().catch(()=>{});$('#takePhoto').disabled=false;$('#startCamera').disabled=true;toast('Kamera aktif.');
  }catch(e){toast('Kamera tidak dapat diakses: '+e.message,true);}
}
function takePhoto(){
  const v=$('#cameraVideo'),c=$('#photoCanvas');if(!v||!v.videoWidth){toast('Kamera belum siap.',true);return;}
  c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);
  state.camera.photo=c.toDataURL('image/jpeg',.78);$('#photoPreview').src=state.camera.photo;$('#photoPreview').classList.remove('hidden');v.classList.add('hidden');
  $('#takePhoto').hidden=true;$('#retakePhoto').hidden=false;$('#submitAttendance').disabled=false;toast('Selfie siap dikirim.');
}
function retakePhoto(){state.camera.photo=null;$('#photoPreview').classList.add('hidden');$('#cameraVideo').classList.remove('hidden');$('#takePhoto').hidden=false;$('#retakePhoto').hidden=true;$('#submitAttendance').disabled=true;if(state.stream){const v=$('#cameraVideo');v.srcObject=state.stream;v.play().catch(()=>{});}else startCamera();}
function stopCamera(){if(state.stream){state.stream.getTracks().forEach(t=>t.stop());state.stream=null;}}
function getGps(){return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error('Browser tidak mendukung GPS.'));navigator.geolocation.getCurrentPosition(pos=>resolve({latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy}),err=>reject(new Error(err.code===1?'Izin lokasi ditolak. Aktifkan izin lokasi browser.':err.code===2?'Lokasi tidak tersedia. Coba aktifkan GPS perangkat.':'Permintaan lokasi habis waktu. Coba kembali.')),{enableHighAccuracy:true,timeout:20000,maximumAge:0})})}
async function submitAttendance(){
  const b=$('#submitAttendance');if(!state.camera)return;setBusy(b,true,'Memproses...');
  try{
    const {jadwalId,kind,photo}=state.camera,payload={jadwalId};
    if(kind==='MASUK'||kind==='IZIN'||kind==='SAKIT'){
      if(!photo)throw new Error('Ambil foto selfie terlebih dahulu.');
      payload.photo=photo;payload.keterangan=($('#attendanceNote')?.value||'').trim();
    }
    if(kind==='MASUK'){
      payload.kelas=$('#attendanceClass').value.trim();
      payload.jumlahMuridHadir=Number($('#attendanceStudentCount').value);
      if(!payload.kelas||payload.kelas.length>50)throw new Error('Isi kelas yang diampu (maksimal 50 karakter).');
      if($('#attendanceStudentCount').value===''||!Number.isInteger(payload.jumlahMuridHadir)||payload.jumlahMuridHadir<0||payload.jumlahMuridHadir>1000)throw new Error('Jumlah murid hadir harus bilangan bulat 0–1000.');
      $('#gpsStatus').textContent='Mengambil lokasi GPS...';const gps=await getGps();payload.gps=gps;$('#gpsStatus').textContent='Lokasi diperoleh · Akurasi ±'+Math.round(gps.accuracy)+' meter. Mengirim ke server...';
      await api('attendanceIn',payload);
    }else if(kind==='IZIN'||kind==='SAKIT'){
      $('#gpsStatus').textContent='Mengirim selfie dan keterangan ke server...';
      await api('attendanceStatus',{...payload,status:kind});
    }else{
      $('#gpsStatus').textContent='Mengambil lokasi GPS...';const gps=await getGps();payload.gps=gps;$('#gpsStatus').textContent='Lokasi diperoleh · Akurasi ±'+Math.round(gps.accuracy)+' meter. Mengirim ke server...';
      await api('attendanceOut',payload);
    }
    closeModal();stopCamera();state.camera=null;state.scheduleData=null;state.historyData=null;state.historyUpdatedAt=0;writeStore('scheduleData',null);writeStore('historyData',null);state.apiCache.clear();toast(`Absensi ${kind==='MASUK'?'Hadir':kind==='PULANG'?'Pulang':kind==='IZIN'?'Izin':'Sakit'} berhasil dicatat.`);await renderUstadz('home');
  }catch(e){toast(e.message,true);if($('#gpsStatus'))$('#gpsStatus').textContent=e.message;setBusy(b,false);}
}
function jakartaDateKey(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function historyDateKey(value){if(!value)return '';const s=String(value);const m=s.match(/^(\d{4}-\d{2}-\d{2})/);if(m)return m[1];const d=new Date(value);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
function historyFilterValue(){return {mode:$('#historyFilterMode')?.value||'day',value:$('#historyFilterValue')?.value||jakartaDateKey()}}
function filteredUstadzHistory(){const f=historyFilterValue(),data=state.historyData||[];return data.filter(a=>{const d=historyDateKey(a.Tanggal);if(!d)return false;if(f.mode==='day')return d===f.value;if(f.mode==='month')return d.slice(0,7)===f.value;if(f.mode==='year')return d.slice(0,4)===f.value;return true})}
function renderUstadzHistoryRows(){const list=filteredUstadzHistory(),body=$('#historyRows'),count=$('#historyCount');if(!body)return;if(count)count.textContent=`${list.length} catatan`;body.innerHTML=list.map(a=>`<tr><td>${esc(historyDateKey(a.Tanggal)||a.Tanggal)}</td><td>${esc(a.namaJadwal)}</td><td>${esc(a.Kelas||'-')}</td><td>${a.JumlahMuridHadir??'-'}</td><td>${a.JamMasuk?new Date(a.JamMasuk).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'}):'-'}</td><td><span class="pill ${['HADIR'].includes(a.StatusMasuk)?'ok':['IZIN','SAKIT'].includes(a.StatusMasuk)?'info':'late'}">${esc(a.StatusMasuk==='TERLAMBAT'?'HADIR':a.StatusMasuk)}</span></td><td>${esc(a.Keterangan||'-')}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">Tidak ada riwayat pada periode yang dipilih.</td></tr>'}
function updateHistoryFilterControl(){const mode=$('#historyFilterMode')?.value||'day',input=$('#historyFilterValue');if(!input)return;input.type=mode==='day'?'date':mode==='month'?'month':'number';input.min=mode==='year'?'2000':undefined;input.max=mode==='year'?'2100':undefined;input.step=mode==='year'?'1':undefined;input.placeholder=mode==='year'?'Tahun':'Pilih periode';input.value=mode==='day'?jakartaDateKey():mode==='month'?jakartaDateKey().slice(0,7):jakartaDateKey().slice(0,4);renderUstadzHistoryRows()}
async function ustadzHistory(){
  const today=jakartaDateKey(),hasData=Array.isArray(state.historyData);
  $('#ustadzContent').innerHTML=`${ustadzTabs('history')}<section class="panel"><div class="panel-head"><div><h2>Riwayat Kehadiran Saya</h2><p>Data absensi pribadi Anda.</p></div><span class="pill info" id="historyCount">${hasData?state.historyData.length:0} catatan</span></div><div class="toolbar history-filters"><select id="historyFilterMode" aria-label="Jenis filter"><option value="day">Per tanggal</option><option value="month">Per bulan</option><option value="year">Per tahun</option></select><input class="field" id="historyFilterValue" type="date" value="${today}" aria-label="Pilih tanggal"><button class="btn soft" id="historyTodayBtn" type="button">Hari ini</button></div><div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Jadwal</th><th>Kelas</th><th>Murid Hadir</th><th>Masuk</th><th>Status</th><th>Keterangan</th></tr></thead><tbody id="historyRows"><tr><td colspan="7" class="empty">${hasData?'Belum ada riwayat pada tanggal ini.':' '}</td></tr></tbody></table></div></section>`;
  bindTabs(t=>renderUstadz(t));
  $('#historyFilterMode').onchange=updateHistoryFilterControl;
  $('#historyFilterValue').onchange=renderUstadzHistoryRows;
  $('#historyTodayBtn').onclick=()=>{const m=$('#historyFilterMode');m.value='day';updateHistoryFilterControl()};
  if(hasData)renderUstadzHistoryRows();
  const isFresh=Date.now()-state.historyUpdatedAt<12000;
  if(!hasData||!isFresh){try{const data=await api('history',{}, {fresh:hasData});if(state.tab!=='history')return;state.historyData=Array.isArray(data)?data:[];state.historyUpdatedAt=Date.now();writeStore('historyData',state.historyData);renderUstadzHistoryRows()}catch(e){if(!hasData){const b=$('#historyRows');if(b)b.innerHTML=`<tr><td colspan="7" class="empty">${esc(e.message)}. Muat ulang tab untuk mencoba kembali.</td></tr>`}else console.warn('Pembaruan riwayat gagal:',e.message)}}
}
function ustadzProfile(){const u=state.user;$('#ustadzContent').innerHTML=`${ustadzTabs('profile')}<section class="panel"><div class="profile-grid"><div><h2>Informasi Akun</h2><div style="display:flex;gap:12px;align-items:center;margin-top:18px"><div class="avatar" style="width:54px;height:54px">${initials(u.nama)}</div><div><b>${esc(u.nama)}</b><div class="small muted">${esc(u.username)} · Ustadz</div></div></div><form id="usernameForm" style="margin-top:20px"><div class="form-field"><label>Ubah Username</label><input name="username" value="${esc(u.username)}" minlength="4" required></div><button class="btn soft" style="margin-top:10px">Simpan Username</button></form></div><div><h2>Ganti Password</h2><form id="passwordForm" style="margin-top:18px"><div class="form-field"><label>Password Lama</label><input name="currentPassword" type="password" required></div><div class="form-field" style="margin-top:11px"><label>Password Baru (min. 8 karakter)</label><input name="newPassword" type="password" minlength="8" required></div><div class="form-field" style="margin-top:11px"><label>Konfirmasi Password Baru</label><input name="confirm" type="password" minlength="8" required></div><button class="btn primary" style="margin-top:12px">Simpan Password</button></form></div></div></section>`;$('#usernameForm').onsubmit=async e=>{e.preventDefault();try{const username=new FormData(e.target).get('username');await api('changeUsername',{username});state.user.username=username;writeStore('user',state.user);toast('Username berhasil diubah.');ustadzProfile()}catch(x){toast(x.message,true)}};$('#passwordForm').onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));if(p.newPassword!==p.confirm)return toast('Konfirmasi password tidak sama.',true);try{await api('changePassword',p);toast('Password berhasil diubah.');e.target.reset()}catch(x){toast(x.message,true)}}}
function modal(html){closeModal();const wrap=document.createElement('div');wrap.id='modalRoot';wrap.className='modal-backdrop';wrap.innerHTML=`<section class="modal">${html}</section>`;wrap.addEventListener('click',e=>{if(e.target===wrap){closeModal();stopCamera()}});document.body.appendChild(wrap)}
function closeModal(){document.querySelector('#modalRoot')?.remove();stopCamera()}
async function boot(){
  const exp=Number(localStorage.getItem('aluzlah_token_exp')||'0');
  if(!state.token||(exp&&Date.now()>exp)){
    localStorage.removeItem('aluzlah_token');
    localStorage.removeItem('aluzlah_token_exp');
    clearAppStorage();
    state.token='';
    state.user=null;
    loginView();
    return;
  }
  if(state.user){
    renderHome();
    api('me',{},{fresh:true}).then(u=>{
      state.user=u;
      writeStore('user',u);
    }).catch(()=>{
      localStorage.removeItem('aluzlah_token');
      clearAppStorage();
      state.token='';
      state.user=null;
      loginView();
    });
    return;
  }
  try{
    state.user=await api('me');
    writeStore('user',state.user);
    await renderHome();
  }catch(e){
    localStorage.removeItem('aluzlah_token');
    clearAppStorage();
    state.token='';
    state.user=null;
    loginView();
  }
}
setInterval(()=>{const c=$('#liveClock');if(c)c.textContent=new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'});const a=$('#nowClock');if(a)a.textContent=new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})},1000);
boot();

document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state.tab==='monitor'&&state.user?.role==='PIMPINAN')loadAdminTab('monitor',true)});
