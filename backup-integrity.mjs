import {createHash} from 'node:crypto';

export const FULL_BACKUP_FORMAT='phanmemgiaoduc-full-backup';
export const FULL_BACKUP_VERSION=4;
export const ESSAY_RETENTION_MS=7*24*60*60*1000;

export function sha256(value){
 const bytes=Buffer.isBuffer(value)?value:Buffer.from(value);
 return createHash('sha256').update(bytes).digest('hex');
}
export function stateCounts(state){
 const out={};
 for(const [key,value] of Object.entries(state||{})){
  out[key]=Array.isArray(value)?{type:'array',count:value.length}:value&&typeof value==='object'?{type:'object',count:Object.keys(value).length}:{type:value===null?'null':typeof value,count:1};
 }
 return out;
}
export function collectBackupFileReferences(state){
 const found=new Map();
 function add(id,row,path,kind){
  if(typeof id!=='string'||!id)return;
  const old=found.get(id)||{id,name:row?.name||'',kind:kind||row?.kind||'',paths:[],createdAt:row?.createdAt||null};
  if(row?.name&&!old.name)old.name=row.name;
  if(kind&&!old.kind)old.kind=kind;
  if(row?.createdAt&&!old.createdAt)old.createdAt=row.createdAt;
  if(old.paths.length<12)old.paths.push(path);
  found.set(id,old);
 }
 function dateString(value){
  if(typeof value==='number'&&Number.isFinite(value)){const millis=value>1e12?value:value*1000;const date=new Date(millis);return Number.isFinite(date.getTime())?date.toISOString():null;}
  if(typeof value==='string'&&value){const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null;}
  return null;
 }
 function walk(value,path='$',inheritedDate=null){
  if(Array.isArray(value)){value.forEach((v,i)=>walk(v,path+'['+i+']',inheritedDate));return;}
  if(!value||typeof value!=='object')return;
  const ownDate=dateString(value.createdAt)||dateString(value.uploadedAt)||dateString(value.submittedAt)||dateString(value.startedAt)||dateString(value.endedAt)||inheritedDate;
  const dated=ownDate?{...value,createdAt:dateString(value.createdAt)||ownDate}:value;
  if(typeof value.fileId==='string')add(value.fileId,dated,path+'.fileId',value.kind);
  else if(typeof value.id==='string'&&value.id.startsWith('essayfile_'))add(value.id,dated,path+'.id','essay');
  if(typeof value.vaultId==='string'&&!value.fileId)add('vault_'+value.vaultId,dated,path+'.vaultId','local-vault');
  for(const [key,child] of Object.entries(value))walk(child,path+'.'+key,ownDate);
 }
 walk(state);
 return [...found.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function decodeBackupFile(file){
 if(!file||typeof file.id!=='string'||!/^[-\w]{1,160}$/.test(file.id)||typeof file.name!=='string'||typeof file.type!=='string'||typeof file.kind!=='string'||typeof file.owner!=='string'||typeof file.data!=='string')throw Error('Thông tin tệp sao lưu không hợp lệ.');
 if(file.data.length>240*1024*1024||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.data))throw Error('Nội dung tệp '+file.name+' không phải Base64 hợp lệ.');
 const data=Buffer.from(file.data,'base64');
 if(!data.length||data.toString('base64')!==file.data)throw Error('Tệp '+file.name+' bị rỗng hoặc hỏng dữ liệu.');
 return data;
}
export function buildBackupManifest(state,files,createdAt=new Date().toISOString()){
 if(!state||typeof state!=='object'||Array.isArray(state)||!Array.isArray(files))throw Error('Thiếu cơ sở dữ liệu hoặc danh sách tệp.');
 const seen=new Set(),items=[];let totalBytes=0;
 for(const file of files){
  if(seen.has(file.id))throw Error('Bản sao lưu có mã tệp trùng lặp: '+file.id);
  seen.add(file.id);const bytes=decodeBackupFile(file);totalBytes+=bytes.length;
  items.push({id:file.id,name:file.name,type:file.type,kind:file.kind,owner:file.owner,createdAt:file.createdAt||null,size:bytes.length,sha256:sha256(bytes)});
 }
 items.sort((a,b)=>a.id.localeCompare(b.id));
 const references=collectBackupFileReferences(state),missing=references.filter(ref=>!seen.has(ref.id));
 const backupTime=Date.parse(createdAt)||Date.now();
 const expiredEssay=missing.filter(ref=>ref.kind==='essay'&&Number.isFinite(Date.parse(ref.createdAt||''))&&backupTime-Date.parse(ref.createdAt)>=ESSAY_RETENTION_MS);
 const expiredIds=new Set(expiredEssay.map(ref=>ref.id));
 const missingRequired=missing.filter(ref=>!expiredIds.has(ref.id));
 const keys=Object.keys(state).sort();
 return {
  schemaVersion:1,createdAt,
  state:{sha256:sha256(Buffer.from(JSON.stringify(state))),keys,counts:stateCounts(state)},
  files:{count:items.length,totalBytes,items},
  references:{uniqueCount:references.length,missingRequired,expiredByRetention:expiredEssay}
 };
}
export function validateFullBackup(backup){
 if(!backup||backup.format!==FULL_BACKUP_FORMAT||backup.version!==FULL_BACKUP_VERSION||backup.scope!=='FULL_DATABASE_AND_FILES')throw Error('Chỉ chấp nhận bản sao lưu toàn diện phiên bản 4.');
 if(!backup.state||typeof backup.state!=='object'||Array.isArray(backup.state)||!Array.isArray(backup.files)||!backup.manifest)throw Error('Bản sao lưu thiếu cơ sở dữ liệu, tệp hoặc bảng kiểm toàn vẹn.');
 const requiredArrays=['classes','accounts','timetable','notifications','gradeBook','learningExams','questionBank','assignments','learningSubmissions','learningAttempts','lessonPlans','learningReports','centerLessons','lessonProgress','teacherExams','teacherSubmissions','enrollmentApplications','classTransferRequests'];
 const missing=requiredArrays.filter(key=>!Array.isArray(backup.state[key]));
 if(missing.length)throw Error('Thiếu nhóm dữ liệu bắt buộc: '+missing.join(', '));
 if(backup.files.length>20000)throw Error('Số lượng tệp vượt giới hạn an toàn.');
 const manifest=buildBackupManifest(backup.state,backup.files,backup.createdAt);
 if(backup.manifest.schemaVersion!==manifest.schemaVersion||backup.manifest.state?.sha256!==manifest.state.sha256)throw Error('Checksum cơ sở dữ liệu không khớp. Tệp sao lưu có thể đã bị thay đổi hoặc hỏng.');
 if(JSON.stringify(backup.manifest.state?.keys||[])!==JSON.stringify(manifest.state.keys))throw Error('Danh sách nhóm dữ liệu không khớp bảng kiểm.');
 if(JSON.stringify(backup.manifest.state?.counts||{})!==JSON.stringify(manifest.state.counts))throw Error('Số lượng bản ghi của các nhóm dữ liệu không khớp bảng kiểm.');
 if(backup.manifest.files?.count!==manifest.files.count||backup.manifest.files?.totalBytes!==manifest.files.totalBytes||JSON.stringify(backup.manifest.files?.items||[])!==JSON.stringify(manifest.files.items))throw Error('Checksum hoặc danh sách tệp không khớp bảng kiểm.');
 if(JSON.stringify(backup.manifest.references||{})!==JSON.stringify(manifest.references))throw Error('Danh sách tệp được tham chiếu hoặc cảnh báo lưu trữ không khớp bảng kiểm.');
 if(manifest.references.missingRequired.length){
  const names=manifest.references.missingRequired.slice(0,12).map(x=>x.name||x.id).join(', ');
  throw Error('Còn '+manifest.references.missingRequired.length+' tệp đang được dữ liệu tham chiếu nhưng chưa được đóng gói: '+names+'. Không cho phép khôi phục bản sao lưu thiếu tệp.');
 }
 return manifest;
}
,inheritedDate=null){
  if(Array.isArray(value)){value.forEach((v,i)=>walk(v,path+'['+i+']',inheritedDate));return;}
  if(!value||typeof value!=='object')return;
  const ownDate=dateString(value.createdAt)||dateString(value.uploadedAt)||dateString(value.submittedAt)||dateString(value.startedAt)||dateString(value.endedAt)||inheritedDate;
  const dated=value.createdAt||ownDate?{...value,createdAt:dateString(value.createdAt)||ownDate}:value;
  if(typeof value.fileId==='string')add(value.fileId,dated,path+'.fileId',value.kind);
  else if(typeof value.id==='string'&&value.id.startsWith('essayfile_'))add(value.id,dated,path+'.id','essay');
  if(typeof value.vaultId==='string'&&!value.fileId){
   const id='vault_'+value.vaultId;
   add(id,dated,path+'.vaultId','local-vault');
  }
  for(const [key,child] of Object.entries(value))walk(child,path+'.'+key,ownDate);
 }
 walk(state);
 return [...found.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function decodeBackupFile(file){
 if(!file||typeof file.id!=='string'||!/^[-\w]{1,160}$/.test(file.id)||typeof file.name!=='string'||typeof file.type!=='string'||typeof file.kind!=='string'||typeof file.owner!=='string'||typeof file.data!=='string')throw Error('Thông tin tệp sao lưu không hợp lệ.');
 if(file.data.length>240*1024*1024||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.data))throw Error('Nội dung tệp '+file.name+' không phải Base64 hợp lệ.');
 const data=Buffer.from(file.data,'base64');
 if(!data.length||data.toString('base64')!==file.data)throw Error('Tệp '+file.name+' bị rỗng hoặc hỏng dữ liệu.');
 return data;
}
export function buildBackupManifest(state,files,createdAt=new Date().toISOString()){
 if(!state||typeof state!=='object'||Array.isArray(state)||!Array.isArray(files))throw Error('Thiếu cơ sở dữ liệu hoặc danh sách tệp.');
 const seen=new Set(),items=[];let totalBytes=0;
 for(const file of files){
  if(seen.has(file.id))throw Error('Bản sao lưu có mã tệp trùng lặp: '+file.id);
  seen.add(file.id);const bytes=decodeBackupFile(file);totalBytes+=bytes.length;
  items.push({id:file.id,name:file.name,type:file.type,kind:file.kind,owner:file.owner,createdAt:file.createdAt||null,size:bytes.length,sha256:sha256(bytes)});
 }
 items.sort((a,b)=>a.id.localeCompare(b.id));
 const references=collectBackupFileReferences(state),missing=references.filter(ref=>!seen.has(ref.id));
 const backupTime=Date.parse(createdAt)||Date.now();
 const expiredEssay=missing.filter(ref=>ref.kind==='essay'&&Number.isFinite(Date.parse(ref.createdAt||''))&&backupTime-Date.parse(ref.createdAt)>=ESSAY_RETENTION_MS);
 const expiredIds=new Set(expiredEssay.map(ref=>ref.id));
 const missingRequired=missing.filter(ref=>!expiredIds.has(ref.id));
 const keys=Object.keys(state).sort();
 return {
  schemaVersion:1,createdAt,
  state:{sha256:sha256(Buffer.from(JSON.stringify(state))),keys,counts:stateCounts(state)},
  files:{count:items.length,totalBytes,items},
  references:{uniqueCount:references.length,missingRequired,expiredByRetention:expiredEssay}
 };
}
export function validateFullBackup(backup){
 if(!backup||backup.format!==FULL_BACKUP_FORMAT||backup.version!==FULL_BACKUP_VERSION||backup.scope!=='FULL_DATABASE_AND_FILES')throw Error('Chỉ chấp nhận bản sao lưu toàn diện phiên bản 4.');
 if(!backup.state||typeof backup.state!=='object'||Array.isArray(backup.state)||!Array.isArray(backup.files)||!backup.manifest)throw Error('Bản sao lưu thiếu cơ sở dữ liệu, tệp hoặc bảng kiểm toàn vẹn.');
 const requiredArrays=['classes','accounts','timetable','notifications','gradeBook','learningExams','questionBank','assignments','learningSubmissions','learningAttempts','lessonPlans','learningReports','centerLessons','lessonProgress','teacherExams','teacherSubmissions','enrollmentApplications','classTransferRequests'];
 const missing=requiredArrays.filter(key=>!Array.isArray(backup.state[key]));
 if(missing.length)throw Error('Thiếu nhóm dữ liệu bắt buộc: '+missing.join(', '));
 if(backup.files.length>20000)throw Error('Số lượng tệp vượt giới hạn an toàn.');
 const manifest=buildBackupManifest(backup.state,backup.files,backup.createdAt);
 if(backup.manifest.schemaVersion!==manifest.schemaVersion||backup.manifest.state?.sha256!==manifest.state.sha256)throw Error('Checksum cơ sở dữ liệu không khớp. Tệp sao lưu có thể đã bị thay đổi hoặc hỏng.');
 if(JSON.stringify(backup.manifest.state?.keys||[])!==JSON.stringify(manifest.state.keys))throw Error('Danh sách nhóm dữ liệu không khớp bảng kiểm.');
 if(JSON.stringify(backup.manifest.state?.counts||{})!==JSON.stringify(manifest.state.counts))throw Error('Số lượng bản ghi của các nhóm dữ liệu không khớp bảng kiểm.');
 if(backup.manifest.files?.count!==manifest.files.count||backup.manifest.files?.totalBytes!==manifest.files.totalBytes||JSON.stringify(backup.manifest.files?.items||[])!==JSON.stringify(manifest.files.items))throw Error('Checksum hoặc danh sách tệp không khớp bảng kiểm.');
 if(JSON.stringify(backup.manifest.references||{})!==JSON.stringify(manifest.references))throw Error('Danh sách tệp được tham chiếu hoặc cảnh báo lưu trữ không khớp bảng kiểm.');
 if(manifest.references.missingRequired.length){
  const names=manifest.references.missingRequired.slice(0,12).map(x=>x.name||x.id).join(', ');
  throw Error('Còn '+manifest.references.missingRequired.length+' tệp đang được dữ liệu tham chiếu nhưng chưa được đóng gói: '+names+'. Không cho phép khôi phục bản sao lưu thiếu tệp.');
 }
 return manifest;
}
