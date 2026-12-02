function db_(){
  const id=PropertiesService.getScriptProperties().getProperty('DB_ID');
  if(!id) throw new Error('Database belum disiapkan. Jalankan setupDatabase() terlebih dahulu.');
  return SpreadsheetApp.openById(id);
}
function rows_(name){const sh=db_().getSheetByName(name); if(!sh) throw new Error('Sheet '+name+' tidak ditemukan.'); const v=sh.getDataRange().getValues(); if(v.length<2)return []; const h=v[0].map(String); return v.slice(1).filter(r=>r.some(c=>c!==''&&c!==null)).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i] instanceof Date?Utilities.formatDate(r[i],APP.TZ,"yyyy-MM-dd'T'HH:mm:ss"):r[i]);return o;});}
function append_(name,obj){const sh=db_().getSheetByName(name);const h=TABLES[name];sh.appendRow(h.map(k=>obj[k]===undefined?'':obj[k]));}
function updateById_(name,idField,id,obj){const sh=db_().getSheetByName(name),v=sh.getDataRange().getValues(),h=v[0],c=h.indexOf(idField);for(let i=1;i<v.length;i++){if(String(v[i][c])===String(id)){h.forEach((k,j)=>{if(Object.prototype.hasOwnProperty.call(obj,k))sh.getRange(i+1,j+1).setValue(obj[k]);});return true;}}return false;}
function setting_(key){const x=rows_('Pengaturan').find(r=>r.Key===key);return x?String(x.Value):String(APP.DEFAULTS[key]||'');}
function setSetting_(key,value,desc){const sh=db_().getSheetByName('Pengaturan'),v=sh.getDataRange().getValues();for(let i=1;i<v.length;i++){if(String(v[i][0])===key){sh.getRange(i+1,2).setValue(value);if(desc)sh.getRange(i+1,3).setValue(desc);return;}}append_('Pengaturan',{Key:key,Value:value,Keterangan:desc||''});}
function now_(){return new Date();}
function dateKey_(d){return Utilities.formatDate(d,APP.TZ,'yyyy-MM-dd');}
function id_(){return Utilities.getUuid();}
function log_(userId,action,detail){try{append_('LogAktivitas',{LogID:id_(),UserID:userId||'',Aktivitas:action,Detail:String(detail||''),Waktu:now_(),IPAddress:''});}catch(e){console.error(e);}}
function withLock_(fn){const l=LockService.getScriptLock();l.waitLock(20000);try{return fn();}finally{l.releaseLock();}}
