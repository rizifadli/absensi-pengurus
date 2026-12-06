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
function dateOnly_(value){if(value instanceof Date)return Utilities.formatDate(value,APP.TZ,'yyyy-MM-dd');const s=String(value==null?'':value).trim();const m=s.match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:s;}
function id_(){return Utilities.getUuid();}
function log_(userId,action,detail){try{append_('LogAktivitas',{LogID:id_(),UserID:userId||'',Aktivitas:action,Detail:String(detail||''),Waktu:now_(),IPAddress:''});}catch(e){console.error(e);}}
function withLock_(fn){const l=LockService.getScriptLock();l.waitLock(20000);try{return fn();}finally{l.releaseLock();}}
