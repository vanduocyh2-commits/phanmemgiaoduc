// October 2026 is an active billing month: its unused receipts must carry into November and later months.
const FIRST_BILLING_MONTH=monthIndex('Tháng 10/2026');
const value=n=>{n=Number(n);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('Khoản tiền không hợp lệ.');return Math.round(n)};
const validDueDate=date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
const vietnamToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
// A configured due date is authoritative: a stale/manual "Quá hạn" status
// must not move debt before that date has passed. Without a valid due date,
// an explicit admin-set "Quá hạn" status remains the manual override.
export function tuitionIsOverdue(record,day=vietnamToday()){
 if(outstanding(record)<=0)return false;
 const dueDate=record?.reminder?.dueDate;
 if(validDueDate(dueDate))return dueDate<day;
 return record?.status==='Quá hạn';
}
export function monthIndex(month){const m=String(month).match(/^(?:Tháng\s+)?(\d{1,2})\/(\d{4})$/);if(!m||+m[1]<1||+m[1]>12)throw Error('Tháng học phí không hợp lệ.');return +m[2]*12+(+m[1]-1)}
export function rawSessionsInMonth(student,month){
 const i=monthIndex(month),joined=String(student.enrolledAt||'').slice(0,10),validJoined=/^\d{4}-\d{2}-\d{2}$/.test(joined),latest=new Map();
 // One billable tuition session is one distinct date + class session (ca 1/2/3).
 // Collapse duplicate historical rows for the same session, keeping the latest edit.
 for(const record of student.attendanceRecords||[]){
  if(!record?.date)continue;
  const key=String(record.date)+'|'+String(record.session||'1'),previous=latest.get(key);
  if(!previous||String(record.updatedAt||'')>=String(previous.updatedAt||''))latest.set(key,record);
 }
 let count=0;
 for(const r of latest.values()){
  if(r.recordedRole!=='teacher'||!r.date||r.tuitionCycleClosed===true||validJoined&&r.date<joined||!(['Có mặt','Muộn'].includes(r.status)||r.status==='Vắng'&&r.makeup===true))continue;
  let assigned;
  try{assigned=r.billingMonth?monthIndex(r.billingMonth):monthIndex(Number(r.date.slice(5,7))+'/'+r.date.slice(0,4));}
  catch{assigned=monthIndex(Number(r.date.slice(5,7))+'/'+r.date.slice(0,4));}
  if(assigned===i)count++;
 }
 return count;
}
export function sessionsInMonth(student,month){const override=student.fees?.[month]?.billingAttendanceOverride;return Number.isInteger(override)&&override>=0?override:rawSessionsInMonth(student,month)}
export function received(record){return record?.paidAmount!==undefined?value(record.paidAmount):record?.status==='Đã đóng'?Math.max(0,(Number(record.amount)||0)-(Number(record.creditApplied)||0)):0}
export function collectible(record){return Math.max(0,(Number(record?.amount)||0)-(Number(record?.creditApplied)||0))}
export function outstanding(record){return Math.max(0,(Number(record?.amount)||0)-(Number(record?.creditApplied)||0)-received(record))}
function enrolledMonthIndex(student){const joined=String(student?.enrolledAt||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(joined))return null;const date=new Date(joined+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==joined)return null;return monthIndex(Number(joined.slice(5,7))+'/'+joined.slice(0,4));}
export function availableCredit(student,month){const index=monthIndex(month),joinedMonth=enrolledMonthIndex(student);const records=Object.entries(student.fees||{}).filter(([m])=>{try{const i=monthIndex(m);return i<index&&i>=FIRST_BILLING_MONTH&&(joinedMonth===null||i>=joinedMonth)}catch{return false}}).sort(([a],[b])=>monthIndex(a)-monthIndex(b));if(!records.length)return 0;const previous=records.at(-1)[1];if(Number.isFinite(Number(previous.creditRemaining)))return Math.round(Math.max(0,Number(previous.creditRemaining)));return Math.round(Math.max(0,received(previous)-(Number(previous.amount)||0)+(Number(previous.creditApplied)||0)))}
export function setPayment(student,month,paidAmount,note='',date){monthIndex(month);const record=student.fees?.[month];if(!record)throw Error('Chưa có khoản học phí tháng này.');if(record.transferredTo){const receiving=student.fees?.[record.transferredTo];if(receiving&&Number(receiving.creditRemaining)>0)throw Error('Khoản nợ đã được chuyển nợ và tạo số dư thừa tại tháng '+record.transferredTo+'. Hãy điều chỉnh tại tháng nhận nợ.');}if(date!==undefined&&date!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))throw Error('Ngày thu không hợp lệ.');record.paidAmount=value(paidAmount);if(date!==undefined)record.paymentDate=date;record.paymentNote=String(note).trim().slice(0,2000);recalculateTuition(student);return record;}

export function quoteTuition(student,month,{rate,photo=0,openingDebt=0,forceOpeningDebt=false,carry=true,otherFee=0,otherLabel='Khoản thu khác',discountType='none',discountValue=0}={}){rate=value(rate);photo=value(photo);openingDebt=value(openingDebt);otherFee=value(otherFee);discountValue=discountType==='percent'?Number(discountValue):value(discountValue);if(!['none','percent','fixed','waiver'].includes(discountType)||!Number.isFinite(discountValue)||discountValue<0||discountType==='percent'&&discountValue>100)throw Error('Mức giảm phần trăm cần từ 0–100.');otherLabel=String(otherLabel||'Khoản thu khác').trim().slice(0,200);const index=monthIndex(month),sessions=sessionsInMonth(student,month),joinedMonth=enrolledMonthIndex(student),isAfterEnrollment=joinedMonth===null||index>=joinedMonth,carryForward=carry&&index>FIRST_BILLING_MONTH&&isAfterEnrollment,openingDebtCharge=forceOpeningDebt?openingDebt:index>FIRST_BILLING_MONTH&&isAfterEnrollment?openingDebt:0;const sources=[];if(carryForward&&discountType!=='waiver')for(const [key,record]of Object.entries(student.fees||{})){let older;try{const sourceIndex=monthIndex(key);older=sourceIndex<index&&sourceIndex>=FIRST_BILLING_MONTH&&(joinedMonth===null||sourceIndex>=joinedMonth)}catch{continue}if(older&&tuitionIsOverdue(record)&&(!record.transferredTo||record.transferredTo===month)){const debt=Math.max(0,(Number(record.amount)||0)-(Number(record.creditApplied)||0)-received(record));if(debt>0)sources.push({month:key,amount:value(debt)});}}sources.sort((a,b)=>monthIndex(a.month)-monthIndex(b.month));const arrears=discountType==='waiver'?0:sources.reduce((n,r)=>n+r.amount,0)+openingDebtCharge,tuition=value(sessions*rate),discount=discountType==='waiver'?tuition:discountType==='percent'?Math.round(tuition*discountValue/100):discountType==='fixed'?Math.min(tuition,discountValue):0,netTuition=tuition-discount,photoCharge=sessions>0?photo:0,amount=discountType==='waiver'?0:value(netTuition+photoCharge+otherFee+arrears);const creditAvailable=availableCredit(student,month),creditApplied=Math.min(amount,creditAvailable);return {creditAvailable,creditApplied,netAmount:amount-creditApplied,waivedExtras:discountType==='waiver'?photoCharge+otherFee+openingDebt:0,waiverScope:discountType==='waiver'?'month':null,version:2,mode:'attendance',rate,photo,otherFee,otherLabel,discountType,discountValue,discount,netTuition,photoCharge,openingDebt:openingDebtCharge,forceOpeningDebt:!!forceOpeningDebt,carry:carryForward,sessions,tuition,arrears,sources,amount};}
export function recalculateTuition(student){const fees=student.fees||{},months=Object.keys(fees).filter(m=>{try{monthIndex(m);return true}catch{return false}}).sort((a,b)=>monthIndex(a)-monthIndex(b));for(const m of months){const r=fees[m];if(r.resetToDefault)r.status='Chưa đóng';if(r.paidAmount!==undefined)r.paidAmount=value(r.paidAmount);else if(r.status==='Đã đóng')r.paidAmount=received(r);if(r.paymentNote!==undefined)r.paymentNote=String(r.paymentNote).slice(0,2000);}for(const record of Object.values(fees))delete record.transferredTo;
 for(const month of months){const record=fees[month];if(record.calculation?.version===2){const q=quoteTuition(student,month,record.calculation);record.amount=q.amount;record.calculation=q;}const credit=availableCredit(student,month);record.creditApplied=Math.min(Number(record.amount)||0,credit);record.creditRemaining=Math.max(0,credit+received(record)-(Number(record.amount)||0));if(record.calculation?.discountType==='waiver'&&record.amount===0&&record.paidAmount===undefined)record.paidAmount=0;if(record.resetToDefault)record.status='Chưa đóng';else if(record.paidAmount!==undefined||credit>0){record.status=outstanding(record)===0?'Đã đóng':record.status==='Quá hạn'?'Quá hạn':'Chưa đóng';}for(const source of record.calculation?.sources||[])if(fees[source.month])fees[source.month].transferredTo=month;}
 return student;
}
export function setTuition(student,month,options={}, {allowPaid=false}={}){student.fees=student.fees||{};const old=student.fees[month];if(old?.status==='Đã đóng'&&received(old)>0&&!allowPaid)throw Error('Khoản đã đóng không được tính lại.');const paid=old&&received(old),actuallyPaid=old?.status==='Đã đóng'&&paid>0;const source={...student,fees:{...student.fees,[month]:{...old,billingAttendanceOverride:undefined}}};const effectiveOptions={...options};const transferredDebt=value(student.pendingTuitionDebt||0);if(transferredDebt>0){effectiveOptions.openingDebt=value(effectiveOptions.openingDebt||0)+transferredDebt;effectiveOptions.forceOpeningDebt=true;}const q=quoteTuition(source,month,effectiveOptions);student.fees[month]={...old,...(actuallyPaid?{paidAmount:paid}:{}),amount:q.amount,status:actuallyPaid?'Đã đóng':old?.status==='Đã đóng'?'Chưa đóng':old?.status||'Chưa đóng',calculation:q};if(transferredDebt>0){student.lastTransferredDebtApplied={amount:transferredDebt,month,appliedAt:new Date().toISOString()};delete student.pendingTuitionDebt;}delete student.fees[month].resetToDefault;delete student.fees[month].billingAttendanceOverride;recalculateTuition(student);return student.fees[month];}


// Resolve each selected class independently, including intentionally zero rates.
export function tuitionOptionsFor(c,s,month,overrides={}){
 const a=s.fees?.[month]?.calculation||{};
 const choose=(key,fallback)=>overrides[key]!==undefined&&overrides[key]!==null?overrides[key]:fallback;
 return {rate:choose('rate',c.tuitionRate??a.rate),photo:choose('photo',c.tuitionPhoto??a.photo??0),otherFee:choose('otherFee',c.tuitionOtherFee??a.otherFee??0),openingDebt:choose('openingDebt',a.openingDebt??0),otherLabel:choose('otherLabel',a.otherLabel??'Khoản thu khác'),discountType:choose('discountType',a.discountType??'none'),discountValue:choose('discountValue',a.discountValue??0),carry:choose('carry',true)};
}
export function feeSelectionKey(c,s){return JSON.stringify([c.id,s.sbd])}
export function selectedTuitionRows(classes,selected){return classes.flatMap(c=>(c.students||[]).filter(s=>selected.has(feeSelectionKey(c,s))).map(s=>({c,s})))}
export function tuitionTotals(rows,month){return rows.reduce((total,{s})=>{const record=s.fees?.[month]||{};total.due+=collectible(record);total.paid+=received(record);total.unpaid+=outstanding(record);return total},{due:0,paid:0,unpaid:0})}

// Apply a deliberately confirmed bulk tuition change to one student.
// Paid invoices and transferred balances are protected from retroactive fee edits.
export function applyTuitionBulkChange(student,classInfo,month,{status='',otherFee,otherMode='replace',otherLabel='Khoản thu khác',paymentDate}={}){
 monthIndex(month);
 if(status&&!['Đã đóng','Chưa đóng','Quá hạn'].includes(status))throw Error('Trạng thái học phí không hợp lệ.');
 if(!['add','replace'].includes(otherMode))throw Error('Cách áp dụng khoản thu khác không hợp lệ.');
 const hasOther=otherFee!==undefined&&otherFee!==null;
 if(hasOther&&(!Number.isFinite(Number(otherFee))||Number(otherFee)<0||Number(otherFee)>1e12))throw Error('Khoản thu khác không hợp lệ.');
 const summary={changed:false,feeChanged:false,statusChanged:false,skippedPaidFee:false,skippedTransferred:false,skippedPaidStatus:false,skippedNoAmount:false};
 let record=student.fees?.[month]||{};
 
 if(status&&!hasOther&&!student.fees?.[month]){summary.skippedNoAmount=true;return summary;}
 if(record.transferredTo){
  summary.skippedTransferred=true;
  return summary;
 }
 if(hasOther){
  if(record.status==='Đã đóng'&&record.calculation?.discountType!=='waiver')summary.skippedPaidFee=true;
  else{
   const previousOther=Number(record.calculation?.otherFee??classInfo.tuitionOtherFee??0)||0;
   const nextOther=otherMode==='add'?previousOther+Number(otherFee):Number(otherFee);
   if(!Number.isFinite(nextOther)||nextOther<0||nextOther>1e12)throw Error('Tổng khoản thu khác sau áp dụng vượt giới hạn cho phép.');
   const options=tuitionOptionsFor(classInfo,student,month,{otherFee:nextOther,otherLabel:String(otherLabel||'Khoản thu khác').trim().slice(0,200)||'Khoản thu khác'});
   setTuition(student,month,options,{allowPaid:true});
   summary.changed=true;summary.feeChanged=true;
  }
 }
 record=student.fees?.[month]||{};
 if(status){
  if(status==='Đã đóng'){
   const paid=received(record),due=collectible(record);
   if(due<=0&&paid<=0)summary.skippedNoAmount=true;
   else if(outstanding(record)===0&&paid>0)summary.skippedPaidStatus=true;
   else{
    setPayment(student,month,Math.max(paid,due),record.paymentNote||'',paymentDate);
    summary.changed=true;summary.statusChanged=true;
   }
  }else if(received(record)>0&&outstanding(record)===0)summary.skippedPaidStatus=true;
  else{
   record.status=status;
   recalculateTuition(student);
   summary.changed=true;summary.statusChanged=true;
  }
 }
 return summary;
}
