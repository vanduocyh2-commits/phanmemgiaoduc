import {styledWorkbook} from './class-reports.mjs';
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID,pbkdf2Sync,timingSafeEqual} from 'node:crypto';
export function removeFamilyCredentials(d,cid,sbd){for(const role of ['student','parent']){const key=familyAccountKey(role,cid,sbd);delete d._auth[key];if(d._familyAccounts)delete d._familyAccounts[key];if(d._familyPasswordVault)delete d._familyPasswordVault[key]}}
export const familyAccountKey=(role,cid,sbd)=>`${role}:${cid}:${sbd}`;
export const familyAccountMeta=(d,role,cid,sbd)=>d._familyAccounts?.[familyAccountKey(role,cid,sbd)]||{};
export const familyAccountActive=(d,role,cid,sbd)=>{const m=familyAccountMeta(d,role,cid,sbd);return !m.deleted&&!m.disabled};
export function familyCredentialKey(d,role,cid,sbd){const key=familyAccountKey(role,cid,sbd);return role==='parent'&&!d._auth[key]?familyAccountKey('student',cid,sbd):key}
const fingerprint=hash=>createHash('sha256').update(hash||'').digest('hex');
const keyFor=secret=>createHash('sha256').update('family-password-v1|'+secret).digest();
function seal(secret,id,password,hash){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',keyFor(secret),iv);cipher.setAAD(Buffer.from(id));const bytes=Buffer.concat([cipher.update(password,'utf8'),cipher.final()]);return {iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:bytes.toString('base64'),fingerprint:fingerprint(hash)}}
function open(d,secret,id,hash){const row=d._familyPasswordVault?.[id];if(!row||row.fingerprint!==fingerprint(hash))return null;try{const cipher=createDecipheriv('aes-256-gcm',keyFor(secret),Buffer.from(row.iv,'base64'));cipher.setAAD(Buffer.from(id));cipher.setAuthTag(Buffer.from(row.tag,'base64'));return Buffer.concat([cipher.update(Buffer.from(row.ciphertext,'base64')),cipher.final()]).toString('utf8')}catch{return null}}
function scope(d,actor,allowed,input){if(!actor||!['admin','teacher'].includes(actor.role)||!allowed.includes(input.classId))throw Error('Không có quyền quản lí tài khoản lớp này.');const c=d.classes.find(c=>c.id===input.classId),s=c?.students.find(s=>s.sbd===input.sbd);if(!s||!['student','parent'].includes(input.role))throw Error('Không tìm thấy tài khoản học sinh / phụ huynh.');return {c,s,id:familyAccountKey(input.role,c.id,s.sbd)}}
export function moveFamilyCredentials(d,secret,fromClassId,toClassId,sbd,toSbd=sbd){
 if(fromClassId===toClassId&&sbd===toSbd)return;
 for(const role of ['student','parent']){
  const oldId=familyAccountKey(role,fromClassId,sbd),id=familyAccountKey(role,toClassId,toSbd),hash=d._auth[oldId],password=hash?open(d,secret,oldId,hash):null;
  if(hash)d._auth[id]=hash;
  if(d._familyAccounts?.[oldId])d._familyAccounts[id]={...d._familyAccounts[oldId],username:role==='parent'?'PH'+toSbd:toSbd,version:randomUUID()};
  if(password!==null)(d._familyPasswordVault??={})[id]=seal(secret,id,password,hash);
  delete d._auth[oldId];if(d._familyAccounts)delete d._familyAccounts[oldId];if(d._familyPasswordVault)delete d._familyPasswordVault[oldId];
 }
}
export function listFamilyAccounts(d,actor,allowed,secret){if(!actor||!['admin','teacher'].includes(actor.role))throw Error('Hãy đăng nhập giáo viên hoặc quản trị.');return {classes:d.classes.filter(c=>allowed.includes(c.id)).map(c=>({id:c.id,name:c.name})),rows:d.classes.filter(c=>allowed.includes(c.id)).flatMap(c=>c.students.flatMap(s=>['student','parent'].map(role=>{const id=familyAccountKey(role,c.id,s.sbd),meta=familyAccountMeta(d,role,c.id,s.sbd),hash=d._auth[familyCredentialKey(d,role,c.id,s.sbd)];return {classId:c.id,className:c.name,sbd:s.sbd,studentName:s.name,name:role==='parent'?s.parentName||'Phụ huynh em '+s.name:s.name,role,username:role==='parent'?'PH'+s.sbd:s.sbd,disabled:!!meta.disabled,deleted:!!meta.deleted,version:fingerprint(JSON.stringify([meta,hash])),passwordAvailable:!meta.deleted&&!!hash}})))}}
export function revealFamilyPassword(d,actor,allowed,secret,input,defaultCache=new Map()){const {id}=scope(d,actor,allowed,input);if(!familyAccountActive(d,input.role,input.classId,input.sbd))throw Error('Tài khoản đã khóa hoặc xóa.');const hash=d._auth[familyCredentialKey(d,input.role,input.classId,input.sbd)],value=open(d,secret,id,hash);if(value===null&&typeof hash==='string'&&/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash)){const [salt,result]=hash.split(':');if(!defaultCache.has(hash))defaultCache.set(hash,timingSafeEqual(pbkdf2Sync('123456',salt,120000,32,'sha256'),Buffer.from(result,'hex')));if(defaultCache.get(hash))return {password:'123456'}}if(value===null)throw Error('Mật khẩu cũ chỉ lưu dạng băm, không thể xem lại. Đặt mật khẩu mới để cấp và xem.');return {password:value}}
export function manageFamilyAccount(d,actor,allowed,secret,input,hashPassword){const {s,id}=scope(d,actor,allowed,input),meta=familyAccountMeta(d,input.role,input.classId,input.sbd),actualVersion=fingerprint(JSON.stringify([meta,d._auth[familyCredentialKey(d,input.role,input.classId,input.sbd)]]));if(input.version!==actualVersion)throw Error('Tài khoản vừa thay đổi. Tải lại danh sách trước khi sửa.');const next={...meta,version:randomUUID(),updatedAt:new Date().toISOString(),updatedBy:actor.username};
 if(input.action==='save'){
 // Học sinh dùng SBD; phụ huynh dùng PH + SBD. Mật khẩu vẫn được tách riêng theo vai trò.
 const username=input.role==='parent'?'PH'+s.sbd:s.sbd;
 for(const c of d.classes)for(const p of c.students)if((c.id!==input.classId||p.sbd!==s.sbd)){const otherUsername=input.role==='parent'?'PH'+p.sbd:p.sbd;if(otherUsername===username)throw Error('Tên đăng nhập đã được dùng bởi hồ sơ khác.');}
 if(input.password!==undefined&&typeof input.password!=='string'||input.password&&(input.password.length<6||input.password.length>200))throw Error('Mật khẩu cần 6–200 ký tự.');if(meta.deleted&&!input.password)throw Error('Nhập mật khẩu mới để tạo lại tài khoản.');
 next.username=username;next.deleted=false;next.disabled=false;
 if(input.password){if(input.role==='student'){const parentId=familyAccountKey('parent',input.classId,s.sbd);if(!d._auth[parentId]&&d._auth[id])d._auth[parentId]=d._auth[id];}const hash=hashPassword(input.password);d._auth[id]=hash;(d._familyPasswordVault??={})[id]=seal(secret,id,input.password,hash);}
 }else if(input.action==='delete'){if(input.role==='student'){const parentId=familyAccountKey('parent',input.classId,s.sbd);if(!d._auth[parentId]&&d._auth[id])d._auth[parentId]=d._auth[id];}next.deleted=true;next.disabled=true;delete d._auth[id];if(d._familyPasswordVault)delete d._familyPasswordVault[id];}
 else if(input.action==='toggle'){if(meta.deleted)throw Error('Tài khoản đã xóa. Hãy tạo lại bằng mật khẩu mới.');next.disabled=!meta.disabled;}
 else throw Error('Thao tác tài khoản chưa hợp lệ.');(d._familyAccounts??={})[id]=next;d._revision=(d._revision||0)+1;return d;
}

export function exportFamilyAccounts(d,actor,allowed,secret,input){
 if(!Array.isArray(input.students)||!input.students.length||input.students.length>5000)throw Error('Chọn từ 1 đến 5000 hồ sơ cần tải.');
 const selected=new Map();for(const item of input.students){scope(d,actor,allowed,{...item,role:'student'});const key=JSON.stringify([item.classId,item.sbd]);if(selected.has(key))throw Error('Danh sách tải bị trùng.');selected.set(key,item)}
 const data=listFamilyAccounts(d,actor,allowed,secret),cache=new Map(),sheets=[];
 const read=row=>{if(row.deleted)return 'Đã xóa đăng nhập';if(row.disabled)return 'Đã khóa';try{return revealFamilyPassword(d,actor,allowed,secret,row,cache).password}catch{return 'Cần cấp lại'}};
 for(const c of data.classes){const students=data.rows.filter(r=>r.role==='student'&&r.classId===c.id&&selected.has(JSON.stringify([r.classId,r.sbd])));if(!students.length)continue;const rows=students.map((r,i)=>{const parent=data.rows.find(p=>p.classId===c.id&&p.sbd===r.sbd&&p.role==='parent');return [i+1,c.name,r.sbd,r.studentName,r.username,read(r),parent.username,read(parent)]});sheets.push({name:c.name,title:('DANH SÁCH TÀI KHOẢN HỌC SINH VÀ PHỤ HUYNH - LỚP '+c.name).toLocaleUpperCase('vi-VN'),subtitle:'MẬT KHẨU KHÔNG ĐỌC LẠI ĐƯỢC GHI CẦN CẤP LẠI · TÀI KHOẢN ĐÃ XÓA/KHÓA ĐƯỢC GHI RÕ',headers:['STT','Lớp','SBD','Họ tên học sinh','Tên đăng nhập học sinh','Mật khẩu học sinh','Tên đăng nhập phụ huynh','Mật khẩu phụ huynh'],rows,widths:[6,14,18,30,24,22,24,22]})}
 const label=sheets.map(s=>s.name).join('_').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').replace(/[^a-zA-Z0-9]+/g,'_').slice(0,130).toUpperCase();return {filename:'DANH_SACH_TAI_KHOAN_LOP_'+label+'.xlsx',bytes:styledWorkbook(sheets)};
}
