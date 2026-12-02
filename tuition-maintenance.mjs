import {createHash,randomUUID} from 'node:crypto';
import {monthIndex,recalculateTuition,quoteTuition,received,outstanding,sessionsInMonth,setTuition,tuitionOptionsFor} from './tuition.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
function selected(d,m,p){if(m?.role!=='admin')throw Error('Chỉ quản trị được cập nhật bản tính học phí.');monthIndex(p.month);if(p.expectedRevision!==d._revision)throw Error('Dữ liệu vừa thay đổi. Tải lại trước khi cập nhật.');if(!Array.isArray(p.students)||!p.students.length||p.students.length>3000)throw Error('Chọn từ 1–3000 học sinh.');const seen=new Set();return p.students.map(r=>{const c=d.classes.find(c=>c.id===r?.classId),s=c?.students.find(s=>s.sbd===r?.sbd),key=JSON.stringify([r?.classId,r?.sbd]);if(!s||seen.has(key))throw Error('Học sinh không tồn tại hoặc bị trùng.');seen.add(key);return {c,s}});}
export function syncTuitionAttendance(d,m,p){
 const rows=selected(d,m,p);let restored=0,needsRate=0,recalculated=0;
 for(const {c,s}of rows){
  const fee=s.fees?.[p.month];if(!fee)continue;
  delete fee.billingAttendanceOverride;
  let saved=null;
  // The reset snapshot is retained even if an earlier sync accidentally cleared resetToDefault.
  for(const batch of [...(d._tuitionResets||[])].reverse()){
   if(batch.month!==p.month)continue;
   const row=(batch.students||[]).find(item=>item.classId===c.id&&item.sbd===s.sbd);
   const snapshot=row?.before?.[p.month];
   if(snapshot?.calculation?.version===2&&Number(snapshot.amount)>0){saved=snapshot.calculation;break;}
  }
  const needsRecovery=!!saved&&received(fee)===0&&!fee.transferredTo&&
   (fee.resetToDefault===true||Number(fee.amount)===0);
  if(needsRecovery){
   const options=tuitionOptionsFor(c,s,p.month,saved);
   if(!Number.isFinite(Number(options.rate))||Number(options.rate)<=0){needsRate++;continue;}
   setTuition(s,p.month,options,{allowPaid:false});restored++;continue;
  }
  if(fee.resetToDefault){
   if(!saved){needsRate++;continue;}
   const options=tuitionOptionsFor(c,s,p.month,saved);
   if(!Number.isFinite(Number(options.rate))||Number(options.rate)<=0){needsRate++;continue;}
   setTuition(s,p.month,options,{allowPaid:false});restored++;continue;
  }
  recalculateTuition(s);recalculated++;
 }
 d._revision++;
 return {updated:rows.length,restored,recalculated,needsRate,sessions:rows.reduce((n,{s})=>n+sessionsInMonth(s,p.month),0)};
}
export function resetTuitionDefaults(d,m,p){const rows=selected(d,m,p),changes=[];let skipped=0;for(const {c,s}of rows){const old=s.fees?.[p.month];if(old?.transferredTo||old&&received(old)>0){skipped++;continue;}if(old?.resetToDefault&&old.billingAttendanceOverride===0&&old.amount===0)continue;const draft=copy(s);draft.fees=draft.fees||{};const before=copy(draft.fees);draft.fees[p.month]={...(draft.fees[p.month]||{}),amount:0,status:'Chưa đóng',paidAmount:0,creditApplied:0,creditRemaining:0,resetToDefault:true,billingAttendanceOverride:0};const q=quoteTuition(draft,p.month,{rate:0,photo:0,otherFee:0,openingDebt:0,carry:false});draft.fees[p.month].calculation=q;recalculateTuition(draft);changes.push({classId:c.id,sbd:s.sbd,before,afterHash:fingerprint(draft.fees),s,fees:draft.fees});}const id=randomUUID();for(const r of changes)r.s.fees=r.fees;if(changes.length){d._tuitionResets=[...(d._tuitionResets||[]),{id,month:p.month,owner:m.username,createdAt:new Date().toISOString(),students:changes.map(({classId,sbd,before,afterHash})=>({classId,sbd,before,afterHash}))}].slice(-10);}d._revision++;return {updated:changes.length,skipped,resetId:changes.length?id:null};}
export function restoreTuitionDefaults(d,m,p){if(m?.role!=='admin')throw Error('Chỉ quản trị được khôi phục bản tính.');if(p.expectedRevision!==d._revision)throw Error('Dữ liệu vừa thay đổi. Tải lại trước khi khôi phục.');const batch=(d._tuitionResets||[]).find(b=>b.id===p.resetId);if(!batch)throw Error('Không còn bản tính trước đó để khôi phục.');const restores=batch.students.map(row=>{const s=d.classes.find(c=>c.id===row.classId)?.students.find(s=>s.sbd===row.sbd);if(!s||fingerprint(s.fees||{})!==row.afterHash)throw Error('Bản tính đã được sửa sau khi về mặc định. Chưa khôi phục để giữ dữ liệu mới.');return {s,before:row.before};});for(const {s,before}of restores){s.fees=copy(before);recalculateTuition(s);}d._tuitionResets=d._tuitionResets.filter(b=>b.id!==batch.id);d._revision++;return {updated:restores.length};}
export function tuitionResetUndo(d,m){return m?.role==='admin'?(d._tuitionResets||[]).slice().reverse().map(({id,month,createdAt,students})=>({id,month,createdAt,count:students.length})):[];}

export function finalizeTuitionReset(d,id){const batch=(d._tuitionResets||[]).find(b=>b.id===id);if(batch)for(const row of batch.students){const s=d.classes.find(c=>c.id===row.classId)?.students.find(s=>s.sbd===row.sbd);if(s)row.afterHash=fingerprint(s.fees||{});}}
