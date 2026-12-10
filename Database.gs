/***** MODULE: Database.gs *****/
var REQUEST_ROWS_ = Object.create(null);
var REQUEST_DB_ = null;
var REQUEST_SHEETS_ = Object.create(null);
var CACHE_VER_PREFIX_ = 'TBL_VER_';

function resetRequestCache_(){
  REQUEST_ROWS_ = Object.create(null);
  REQUEST_DB_ = null;
  REQUEST_SHEETS_ = Object.create(null);
}
function db_(){
  if(REQUEST_DB_) return REQUEST_DB_;
  const id=PropertiesService.getScriptProperties().getProperty('DB_ID');
  if(!id) throw new Error('Database belum disiapkan. Jalankan setupDatabase() terlebih dahulu.');
  REQUEST_DB_=SpreadsheetApp.openById(id);
  return REQUEST_DB_;
}
function sheet_(name){
  if(Object.prototype.hasOwnProperty.call(REQUEST_SHEETS_,name)) return REQUEST_SHEETS_[name];
  const sh=db_().getSheetByName(name);
  if(!sh) throw new Error('Sheet '+name+' tidak ditemukan.');
  REQUEST_SHEETS_[name]=sh;
  return sh;
}
function cacheVersion_(name){
  try{
    return CacheService.getScriptCache().get(CACHE_VER_PREFIX_+name) || '1';
  }catch(e){return '1';}
}
function bumpCacheVersion_(name){
  try{
    CacheService.getScriptCache().put(CACHE_VER_PREFIX_+name, String(Date.now()), 21600);
  }catch(e){}
}
function rows_(name){
  if(Object.prototype.hasOwnProperty.call(REQUEST_ROWS_,name)) return REQUEST_ROWS_[name];
  const canCrossCache = (name==='Users' || name==='Jadwal' || name==='Pengaturan');
  let cacheKey = '';
  if(canCrossCache){
    try{
      cacheKey = 'ROWS_V2_' + name + '_' + cacheVersion_(name);
      const cachedStr = CacheService.getScriptCache().get(cacheKey);
      if(cachedStr){
        const parsed = JSON.parse(cachedStr);
        REQUEST_ROWS_[name] = parsed;
        return parsed;
      }
    }catch(e){}
  }
  const sh=sheet_(name);
  const lastRow=sh.getLastRow(), lastCol=sh.getLastColumn();
  if(lastRow<2 || lastCol<1) return REQUEST_ROWS_[name]=[];
  const v=sh.getRange(1,1,lastRow,lastCol).getValues(), h=v[0].map(String);
  const result=v.slice(1).filter(r=>r.some(c=>c!==''&&c!==null)).map(r=>{
    const o={};
    for(let i=0;i<h.length;i++){
      const cell=r[i];
      o[h[i]]=cell instanceof Date?Utilities.formatDate(cell,APP.TZ,"yyyy-MM-dd'T'HH:mm:ss"):cell;
    }
    return o;
  });
  REQUEST_ROWS_[name]=result;
  if(canCrossCache && cacheKey){
    try{
      const serialized = JSON.stringify(result);
      if(serialized.length < 95000) CacheService.getScriptCache().put(cacheKey, serialized, 120);
    }catch(e){}
  }
  return result;
}
function invalidateRows_(name){
  delete REQUEST_ROWS_[name];
  if(name==='Users' || name==='Jadwal' || name==='Pengaturan'){
    bumpCacheVersion_(name);
  }
}
function append_(name,obj){
  const sh=sheet_(name);
  if(!TABLES[name]) throw new Error('Tabel '+name+' tidak tersedia.');
  const headers=TABLES[name];
  const row=headers.map(k=>Object.prototype.hasOwnProperty.call(obj,k)?obj[k]:'');
  sh.appendRow(row);
  invalidateRows_(name);
}
function updateById_(name,idField,id,obj){
  const sh=sheet_(name);
  const lastRow=sh.getLastRow(),lastCol=sh.getLastColumn();
  if(lastRow<2||lastCol<1)return false;
  const h=sh.getRange(1,1,1,lastCol).getValues()[0].map(String);
  const c=h.indexOf(idField);
  if(c<0)return false;
  const idColVals=sh.getRange(2,c+1,lastRow-1,1).getValues();
  const targetId=String(id);
  for(let i=0;i<idColVals.length;i++){
    if(String(idColVals[i][0])===targetId){
      const rowNum=i+2;
      const row=sh.getRange(rowNum,1,1,lastCol).getValues()[0];
      for(let j=0;j<h.length;j++){
        if(Object.prototype.hasOwnProperty.call(obj,h[j])) row[j]=obj[h[j]];
      }
      sh.getRange(rowNum,1,1,lastCol).setValues([row]);
      invalidateRows_(name);
      return true;
    }
  }
  return false;
}
function setting_(key){const x=rows_('Pengaturan').find(r=>r.Key===key);return x?String(x.Value):String(APP.DEFAULTS[key]||'');}
function setSetting_(key,value,desc){
  const sh=sheet_('Pengaturan'),last=sh.getLastRow();
  if(last>1){
    const v=sh.getRange(2,1,last-1,1).getValues();
    for(let i=0;i<v.length;i++)if(String(v[i][0])===key){sh.getRange(i+2,2,1,2).setValues([[value,desc||'']]);invalidateRows_('Pengaturan');return;}
  }
  append_('Pengaturan',{Key:key,Value:value,Keterangan:desc||''});
}
function now_(){return new Date();}
function dateKey_(d){return Utilities.formatDate(d,APP.TZ,'yyyy-MM-dd');}
function dateOnly_(value){if(value instanceof Date)return Utilities.formatDate(value,APP.TZ,'yyyy-MM-dd');const s=String(value==null?'':value).trim();const m=s.match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:s;}
function id_(){return Utilities.getUuid();}
function log_(userId,action,detail){try{append_('LogAktivitas',{LogID:id_(),UserID:userId||'',Aktivitas:action,Detail:String(detail||''),Waktu:now_(),IPAddress:''});}catch(e){console.error(e);}}
function withLock_(fn){const l=LockService.getScriptLock();l.waitLock(20000);try{return fn();}finally{l.releaseLock();}}
