import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,saveClassAttendance,moveAttendanceBillingMonth,studentTuitionHistory,restoreClassAttendanceBillingMonths,updateStudentEnrollmentDate} from '../portal-server.mjs';
import {rawSessionsInMonth,setTuition,tuitionOptionsFor,tuitionTotals} from '../tuition.mjs';
import {attendanceHistory} from '../attendance-history.mjs';

const teacher={role:'teacher',username:'teacher',account:{id:'t1'}};
const admin={role:'admin',username:'admin',account:{id:'account_admin'}};
function fixture(){
 const d=emptyState('admin-test-123456');
 d.accounts.push({id:'t1',username:'teacher',role:'teacher'});
 d.classes=[{id:'c1',name:'8A',teacherId:'t1',tuitionRate:100000,tuitionPhoto:0,students:[{sbd:'S1',name:'An',enrolledAt:'2026-09-01',fees:{},attendanceRecords:[]}]}];
 return d;
}
function save(d,date,session='1',status='Có mặt'){
 return saveClassAttendance(d,teacher,{classId:'c1',date,session,marks:[{sbd:'S1',status}]});
}
test('attendance history numbers each ca separately within a month',()=>{
 const d=fixture();save(d,'2026-10-03','1');save(d,'2026-10-10','1');
 const history=attendanceHistory(d,teacher,['c1'],{classId:'c1'});
 assert.deepEqual(history.sessions.map(r=>[r.date,r.session,r.lessonNo]),[
  ['2026-10-10','1',2],['2026-10-03','1',1]
 ]);
});
test('moving a teacher-recorded session changes its billing month without changing its real date',()=>{
 const d=fixture();save(d,'2026-10-03','1');save(d,'2026-10-10','1');
 const s=d.classes[0].students[0];
 assert.equal(rawSessionsInMonth(s,'Tháng 10/2026'),2);
 const result=moveAttendanceBillingMonth(d,admin,{classId:'c1',sbd:'S1',date:'2026-10-03',session:'1',targetMonth:'Tháng 11/2026'});
 assert.deepEqual(result,{changed:true,from:'Tháng 10/2026',to:'Tháng 11/2026'});
 const moved=s.attendanceRecords.find(r=>r.date==='2026-10-03');
 assert.equal(moved.date,'2026-10-03');
 assert.equal(moved.billingMonth,'Tháng 11/2026');
 assert.equal(rawSessionsInMonth(s,'Tháng 10/2026'),1);
 assert.equal(rawSessionsInMonth(s,'Tháng 11/2026'),1);
 assert.equal(s.fees['Tháng 10/2026'].calculation.sessions,1);
 assert.equal(s.fees['Tháng 11/2026'].calculation.sessions,1);
});
test('editing a previously moved attendance record preserves its assigned billing month',()=>{
 const d=fixture();save(d,'2026-10-03','1');moveAttendanceBillingMonth(d,admin,{classId:'c1',sbd:'S1',date:'2026-10-03',session:'1',targetMonth:'Tháng 11/2026'});
 save(d,'2026-10-03','1','Muộn');
 const record=d.classes[0].students[0].attendanceRecords.find(r=>r.date==='2026-10-03');
 assert.equal(record.status,'Muộn');
 assert.equal(record.billingMonth,'Tháng 11/2026');
 assert.equal(rawSessionsInMonth(d.classes[0].students[0],'Tháng 11/2026'),1);
});
test('only administrators may move billable attendance and non-billable absences are rejected',()=>{
 const d=fixture();save(d,'2026-10-03');
 assert.throws(()=>moveAttendanceBillingMonth(d,teacher,{classId:'c1',sbd:'S1',date:'2026-10-03',session:'1',targetMonth:'Tháng 11/2026'}),/Chỉ quản trị/);
 save(d,'2026-10-04','1','Vắng');
 assert.throws(()=>moveAttendanceBillingMonth(d,admin,{classId:'c1',sbd:'S1',date:'2026-10-04',session:'1',targetMonth:'Tháng 11/2026'}),/không học bù/);
});
test('administrator tuition history preserves every distinct date/session pair and lesson number',()=>{
 const d=fixture();save(d,'2026-10-03','1');save(d,'2026-10-03','2','Muộn');save(d,'2026-10-10','1');
 const history=studentTuitionHistory(d,admin,{classId:'c1',sbd:'S1'});
 assert.equal(history.student.name,'An');
 assert.equal(history.fees.length,1);
 assert.equal(history.fees[0].month,'Tháng 10/2026');
 assert.deepEqual(history.attendance.map(r=>[r.date,r.session,r.lessonNo]),[['2026-10-03','1',1],['2026-10-03','2',2],['2026-10-10','1',3]]);
 assert.throws(()=>studentTuitionHistory(d,teacher,{classId:'c1',sbd:'S1'}),/Chỉ quản trị/);
});

test('moving one ca on a date changes only that date/session billing month',()=>{
 const d=fixture();save(d,'2026-10-03','1');save(d,'2026-10-03','2','Muộn');
 const s=d.classes[0].students[0];
 const result=moveAttendanceBillingMonth(d,admin,{classId:'c1',sbd:'S1',date:'2026-10-03',session:'2',targetMonth:'Tháng 11/2026'});
 assert.deepEqual(result,{changed:true,from:'Tháng 10/2026',to:'Tháng 11/2026'});
 assert.equal(s.attendanceRecords.find(r=>r.session==='1').billingMonth,undefined);
 assert.equal(s.attendanceRecords.find(r=>r.session==='2').billingMonth,'Tháng 11/2026');
 assert.equal(rawSessionsInMonth(s,'Tháng 10/2026'),1);
 assert.equal(rawSessionsInMonth(s,'Tháng 11/2026'),1);
});
test('class billing restoration resets assigned months to attendance dates and preserves paid receipts',()=>{
 const d=fixture();save(d,'2026-11-03','1');save(d,'2026-11-03','2','Muộn');
 const s=d.classes[0].students[0];s.fees['Tháng 11/2026']={amount:200000,status:'Đã đóng',paidAmount:200000,paymentDate:'2026-11-05',paymentNote:'Tiền mặt',calculation:{version:2,rate:100000,photo:0,otherFee:0,discountType:'none',discountValue:0,carry:true}};
 for(const r of s.attendanceRecords)r.billingMonth='Tháng 12/2026';
 d.classes[0].name='9A3';
 const result=restoreClassAttendanceBillingMonths(d,admin,{classId:'c1'});
 assert.equal(result.changedRecords,2);assert.equal(result.changedStudents,1);
 assert.equal(s.attendanceRecords.every(r=>r.billingMonth==='Tháng 11/2026'),true);
 assert.equal(s.attendanceRecords.every(r=>r.billingMonthHistory?.[0]?.to==='Tháng 11/2026'),true);
 assert.equal(rawSessionsInMonth(s,'Tháng 11/2026'),1);assert.equal(rawSessionsInMonth(s,'Tháng 12/2026'),0);
 assert.equal(s.fees['Tháng 11/2026'].paidAmount,200000);assert.equal(s.fees['Tháng 11/2026'].paymentDate,'2026-11-05');assert.equal(s.fees['Tháng 11/2026'].paymentNote,'Tiền mặt');
});
test('bulk billing restoration is restricted to the three confirmed affected classes',()=>{
 const d=fixture();assert.throws(()=>restoreClassAttendanceBillingMonths(d,admin,{classId:'c1'}),/chỉ áp dụng cho lớp 9A2, 9A3 và 11A2/);
});
test('one restore action restores November billing and carries only its unpaid balance into December',()=>{
 const d=fixture(),base=d.classes[0];base.name='9A3';base.tuitionRate=40000;base.tuitionPhoto=10000;
 const second={...base,id:'c2',name:'11A2',students:[{...base.students[0],sbd:'S2',name:'Bình',fees:{},attendanceRecords:[]}]};d.classes.push(second);
 const saveFor=(classId,sbd,date)=>saveClassAttendance(d,teacher,{classId,date,session:'1',marks:[{sbd,status:'Có mặt'}]});
 for(let day=1;day<=9;day++)saveFor('c1','S1',`2026-11-${String(day).padStart(2,'0')}`);
 for(let day=10;day<=12;day++)saveFor('c2','S2',`2026-11-${String(day).padStart(2,'0')}`);
 for(const c of d.classes){const s=c.students[0];c.tuitionCarryForwardDisabledMonths=['Tháng 12/2026'];for(const row of s.attendanceRecords)row.billingMonth='Tháng 12/2026';s.fees['Tháng 10/2026']={amount:100000,status:'Đã đóng',paidAmount:100000,paymentDate:'2026-10-20',paymentNote:'Đã thu tháng 10'};setTuition(s,'Tháng 11/2026',{rate:40000,photo:10000,carry:true});s.fees['Tháng 11/2026'].status='Quá hạn';setTuition(s,'Tháng 12/2026',{rate:40000,photo:10000,carry:false});if(c.id==='c1')s.attendanceRecords.push({date:'2026-10-20',session:'1',status:'Có mặt',recordedRole:'teacher',recordedBy:'teacher',billingMonth:'Tháng 10/2026',updatedAt:'2026-10-20T10:00:00.000Z'});}
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.deepEqual(result.classes.map(row=>row.className),['9A3','11A2']);
 assert.equal(result.changedRecords,12);assert.equal(result.changedStudents,2);assert.equal(result.recalculatedStudents,2);assert.equal(d.classes.every(row=>!row.tuitionCarryForwardDisabledMonths),true);
 for(const [c,expectedSessions,expectedAmount] of [[d.classes[0],9,370000],[d.classes[1],3,130000]]){
  const s=c.students[0];
  const novemberRows=s.attendanceRecords.filter(row=>row.date.startsWith('2026-11-'));
  assert.equal(novemberRows.every(row=>row.billingMonth==='Tháng 11/2026'),true);
  assert.equal(novemberRows.every(row=>row.billingMonthHistory.at(-1).from==='Tháng 12/2026'&&row.billingMonthHistory.at(-1).to==='Tháng 11/2026'),true);
  if(c.id==='c1')assert.equal(s.attendanceRecords.find(row=>row.date==='2026-10-20').billingMonth,'Tháng 10/2026');
  assert.equal(rawSessionsInMonth(s,'Tháng 11/2026'),expectedSessions);
  assert.equal(rawSessionsInMonth(s,'Tháng 12/2026'),0);
  assert.equal(s.fees['Tháng 11/2026'].calculation.sessions,expectedSessions);
  assert.equal(s.fees['Tháng 11/2026'].amount,expectedAmount);
  assert.equal(s.fees['Tháng 12/2026'].calculation.sessions,0);
  assert.equal(s.fees['Tháng 12/2026'].calculation.arrears,expectedAmount);
  assert.equal(s.fees['Tháng 12/2026'].amount,expectedAmount);
  assert.equal(s.fees['Tháng 12/2026'].calculation.carry,true);assert.equal(tuitionOptionsFor(c,s,'Tháng 12/2026').carry,true);assert.equal(tuitionOptionsFor(c,s,'Tháng 11/2026').carry,true);
  assert.equal(s.fees['Tháng 11/2026'].transferredTo,'Tháng 12/2026');
  assert.equal(s.fees['Tháng 10/2026'].paidAmount,100000);
  assert.equal(s.fees['Tháng 10/2026'].paymentDate,'2026-10-20');
  assert.equal(s.fees['Tháng 10/2026'].paymentNote,'Đã thu tháng 10');
 }
});

test('restore repairs a stale December transfer marker when the November invoice is zeroed',()=>{
 const d=fixture(),c=d.classes[0];c.name='9A3';c.tuitionRate=40000;c.tuitionPhoto=10000;
 const s=c.students[0];
 for(let day=1;day<=9;day++)save(d,'2026-11-'+String(day).padStart(2,'0'));
 s.fees['Tháng 11/2026']={amount:0,status:'Chưa đóng',paidAmount:0,transferredTo:'Tháng 12/2026',resetToDefault:true,calculation:{version:2,rate:0,photo:0,otherFee:0,discountType:'none',discountValue:0,carry:false}};
 s.fees['Tháng 12/2026']={amount:0,status:'Chưa đóng',paidAmount:0};
 const result=restoreClassAttendanceBillingMonths(d,admin,{classId:'c1'});
 assert.equal(result.recalculatedStudents,1);
 assert.equal(result.protectedTransferredStudents,0);
 assert.equal(s.fees['Tháng 11/2026'].calculation.sessions,9);
 assert.equal(s.fees['Tháng 11/2026'].amount,370000);
 assert.equal(s.fees['Tháng 11/2026'].status,'Chưa đóng');
 assert.equal(s.fees['Tháng 11/2026'].transferredTo,undefined);
 assert.equal(s.fees['Tháng 12/2026'].amount,0);
});

test('restore recalculates November tuition even when a previous restore already removed billingMonth and the November invoice is zeroed',()=>{
 const d=fixture(),base=d.classes[0];base.name='9A3';base.tuitionRate=40000;base.tuitionPhoto=10000;
 const second={...base,id:'c2',name:'11A2',students:[{...base.students[0],sbd:'S2',name:'Bình',fees:{},attendanceRecords:[]}]};d.classes.push(second);
 const saveFor=(classId,sbd,date)=>saveClassAttendance(d,teacher,{classId,date,session:'1',marks:[{sbd,status:'Có mặt'}]});
 for(let day=1;day<=9;day++)saveFor('c1','S1',`2026-11-${String(day).padStart(2,'0')}`);
 for(let day=10;day<=12;day++)saveFor('c2','S2',`2026-11-${String(day).padStart(2,'0')}`);
 for(const c of d.classes){
  const student=c.students[0];student.fees['Tháng 10/2026']={amount:100000,status:'Đã đóng',paidAmount:100000,paymentDate:'2026-10-20',paymentNote:'Đã thu tháng 10',calculation:{version:2,rate:40000,photo:10000,otherFee:0,discountType:'none',discountValue:0,carry:true}};
  student.fees['Tháng 11/2026']={amount:0,status:'Chưa đóng',paidAmount:0,resetToDefault:true,calculation:{version:2,rate:0,photo:0,otherFee:0,discountType:'none',discountValue:0,carry:false}};
  for(const row of student.attendanceRecords)delete row.billingMonth;
 }
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(result.recalculatedStudents,2);assert.equal(result.needsRate,0);
 for(const [c,count,amount] of [[d.classes[0],9,370000],[d.classes[1],3,130000]]){
  const student=c.students[0];
  assert.equal(student.fees['Tháng 11/2026'].calculation.sessions,count);
  assert.equal(student.fees['Tháng 11/2026'].amount,amount);
  assert.equal(student.fees['Tháng 10/2026'].paidAmount,100000);
  assert.equal(student.fees['Tháng 10/2026'].paymentDate,'2026-10-20');
  assert.equal(student.attendanceRecords.every(row=>row.billingMonth==='Tháng 11/2026'),true);
 }
});
test('lesson numbering restarts at Buổi 1 in a new month while preserving ca order',()=>{const d=fixture();save(d,'2026-10-31','1');save(d,'2026-10-31','2');save(d,'2026-11-01','1');save(d,'2026-11-01','2');const h=attendanceHistory(d,teacher,['c1'],{classId:'c1'});assert.deepEqual(h.sessions.map(r=>[r.date,r.session,r.lessonNo]),[['2026-11-01','1',1],['2026-11-01','2',2],['2026-10-31','1',1],['2026-10-31','2',2]]);});
test('lesson numbering is independent for each class within the same month',()=>{const d=fixture();save(d,'2026-11-01','1');save(d,'2026-11-08','1');const other={...d.classes[0],id:'c2',name:'8B',students:[{...d.classes[0].students[0],attendanceRecords:[]}]};d.classes.push(other);saveClassAttendance(d,teacher,{classId:'c2',date:'2026-11-03',session:'1',marks:[{sbd:'S1',status:'Có mặt'}]});const a=attendanceHistory(d,teacher,['c1'],{classId:'c1'}),b=attendanceHistory(d,teacher,['c2'],{classId:'c2'});assert.deepEqual(a.sessions.map(r=>r.lessonNo),[2,1]);assert.deepEqual(b.sessions.map(r=>r.lessonNo),[1]);});

test('administrator can correct enrollment date and recalculate monthly tuition while preserving payments and attendance history',()=>{
 const d=fixture(),c=d.classes[0],s=c.students[0];c.tuitionRate=40000;c.tuitionPhoto=10000;s.enrolledAt='2026-11-02';
 save(d,'2026-11-01','1','Có mặt');save(d,'2026-11-06','1','Có mặt');
 setTuition(s,'Tháng 11/2026',{rate:40000,photo:10000,carry:false});
 s.fees['Tháng 11/2026'].paidAmount=20000;s.fees['Tháng 11/2026'].paymentDate='2026-11-10';s.fees['Tháng 11/2026'].paymentNote='Đã thu một phần';s.fees['Tháng 11/2026'].status='Chưa đóng';
 const beforeAttendance=structuredClone(s.attendanceRecords),revision=d._revision;
 const summary=updateStudentEnrollmentDate(d,admin,{classId:'c1',sbd:'S1',enrolledAt:'2026-11-01',expectedRevision:revision});
 assert.equal(summary.changed,true);assert.equal(summary.previousEnrollmentDate,'2026-11-02');assert.equal(s.enrolledAt,'2026-11-01');
 assert.equal(rawSessionsInMonth(s,'Tháng 11/2026'),2);assert.equal(s.fees['Tháng 11/2026'].calculation.sessions,2);assert.equal(s.fees['Tháng 11/2026'].amount,90000);
 assert.equal(s.fees['Tháng 11/2026'].paidAmount,20000);assert.equal(s.fees['Tháng 11/2026'].paymentDate,'2026-11-10');assert.equal(s.fees['Tháng 11/2026'].paymentNote,'Đã thu một phần');assert.deepEqual(s.attendanceRecords,beforeAttendance);
 assert.throws(()=>updateStudentEnrollmentDate(d,teacher,{classId:'c1',sbd:'S1',enrolledAt:'2026-11-01'}),/Chỉ quản trị/);
 assert.throws(()=>updateStudentEnrollmentDate(d,admin,{classId:'c1',sbd:'S1',enrolledAt:'2099-12-31'}),/không được ở tương lai/);
});


test('one center-wide November tuition recovery includes every class and preserves paid fees while carrying only overdue balances',()=>{
 const d=fixture();
 const makeClass=(id,name,rate,photo,students)=>({id,name,teacherId:'t1',tuitionRate:rate,tuitionPhoto:photo,students});
 const makeStudent=(sbd,name,sessionCount,feeStatus='Chưa đóng')=>{
  const attendanceRecords=Array.from({length:sessionCount},(_,i)=>({date:'2026-11-'+String(i+1).padStart(2,'0'),session:'1',status:'Có mặt',recordedRole:'teacher',recordedBy:'teacher',billingMonth:'Tháng 12/2026'}));
  const fee={amount:0,status:feeStatus,paidAmount:0,resetToDefault:true,calculation:{version:2,rate:0,photo:0,otherFee:0,discountType:'none',discountValue:0,carry:false}};
  return {sbd,name,enrolledAt:'2026-11-01',attendanceRecords,fees:{'Tháng 11/2026':fee,'Tháng 12/2026':{amount:0,status:'Chưa đóng',paidAmount:0,calculation:{version:2,rate:0,photo:0,otherFee:0,discountType:'none',discountValue:0,carry:false}}}};
 };
 const unpaid9a2=makeStudent('9A2-01','An',2),paid9a2=makeStudent('9A2-02','Bình',1,'Đã đóng');
 paid9a2.fees['Tháng 11/2026']={amount:50000,status:'Đã đóng',paidAmount:50000,paymentDate:'2026-11-20',paymentNote:'Đã thu đủ',calculation:{version:2,rate:40000,photo:10000,otherFee:0,discountType:'none',discountValue:0,carry:true,sessions:1}};
 const unpaid9a3=makeStudent('9A3-01','Chi',1),overdue11a2=makeStudent('11A2-01','Dung',2,'Quá hạn');
 d.classes=[
  makeClass('9a2','9A2',40000,10000,[unpaid9a2,paid9a2]),
  makeClass('9a3','9A3',40000,10000,[unpaid9a3]),
  makeClass('11a2','11A2',50000,10000,[overdue11a2])
 ];
 const beforeDates=[unpaid9a2,paid9a2,unpaid9a3,overdue11a2].map(student=>student.attendanceRecords.map(row=>row.date));
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreWholeCenter:true});
 assert.equal(result.scope,'center');assert.equal(result.classCount,3);assert.equal(result.studentCount,4);
 assert.deepEqual(result.classes.map(row=>row.className),['9A2','9A3','11A2']);
 assert.equal(unpaid9a2.fees['Tháng 11/2026'].calculation.sessions,2);assert.equal(unpaid9a2.fees['Tháng 11/2026'].amount,90000);
 assert.equal(unpaid9a3.fees['Tháng 11/2026'].calculation.sessions,1);assert.equal(unpaid9a3.fees['Tháng 11/2026'].amount,50000);
 assert.equal(overdue11a2.fees['Tháng 11/2026'].calculation.sessions,2);assert.equal(overdue11a2.fees['Tháng 11/2026'].amount,110000);
 assert.equal(overdue11a2.fees['Tháng 11/2026'].status,'Quá hạn');
 assert.equal(overdue11a2.fees['Tháng 12/2026'].calculation.arrears,110000);
 assert.deepEqual(unpaid9a2.fees['Tháng 12/2026'].calculation.sources,[]);
 assert.deepEqual(unpaid9a3.fees['Tháng 12/2026'].calculation.sources,[]);
 assert.equal(paid9a2.fees['Tháng 11/2026'].amount,50000);assert.equal(paid9a2.fees['Tháng 11/2026'].paidAmount,50000);
 assert.equal(paid9a2.fees['Tháng 11/2026'].paymentDate,'2026-11-20');assert.equal(paid9a2.fees['Tháng 11/2026'].paymentNote,'Đã thu đủ');
 assert.deepEqual([unpaid9a2,paid9a2,unpaid9a3,overdue11a2].map(student=>student.attendanceRecords.map(row=>row.date)),beforeDates);
 assert.equal([unpaid9a2,paid9a2,unpaid9a3,overdue11a2].every(student=>student.attendanceRecords.every(row=>row.billingMonth==='Tháng 11/2026')),true);
});


test('attendance recalculation falls back to the saved student rate when class rate is zero or blank',()=>{
 const d=fixture(),c=d.classes[0],s=c.students[0];
 c.name='8B';c.tuitionRate=0;c.tuitionPhoto=10000;
 s.fees['Tháng 11/2026']={amount:0,status:'Chưa đóng',paidAmount:0,calculation:{version:2,mode:'attendance',rate:40000,photo:10000,otherFee:0,discountType:'none',discountValue:0,carry:false}};
 saveClassAttendance(d,teacher,{classId:'c1',date:'2026-11-03',session:'1',marks:[{sbd:'S1',status:'Có mặt'}]});
 assert.equal(s.fees['Tháng 11/2026'].calculation.sessions,1);
 assert.equal(s.fees['Tháng 11/2026'].calculation.rate,40000);
 assert.equal(s.fees['Tháng 11/2026'].amount,50000);
 const total=tuitionTotals([{s}], 'Tháng 11/2026');
 assert.equal(total.due,50000);
});
