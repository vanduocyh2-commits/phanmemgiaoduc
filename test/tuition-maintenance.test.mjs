import {test} from 'node:test';import assert from 'node:assert/strict';
import {resetTuitionDefaults,restoreTuitionDefaults,syncTuitionAttendance,tuitionResetUndo} from '../tuition-maintenance.mjs';import {setTuition,setPayment,recalculateTuition,sessionsInMonth} from '../tuition.mjs';import {emptyState,recalculateSelectedTuition,createPortalServer,restoreClassAttendanceBillingMonths,restoreNovemberTuitionOnce} from '../portal-server.mjs';
const month='Tháng 10/2026',admin={role:'admin',username:'admin'};
function fixture(){const d=emptyState('admin-test-123456');d.classes=[{id:'a',name:'8A',tuitionRate:100000,students:[{sbd:'1',name:'An',attendanceRecords:[{date:'2026-10-01',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'}],fees:{}},{sbd:'2',name:'Bình',attendanceRecords:[],fees:{}}]}];for(const s of d.classes[0].students)setTuition(s,month,{rate:100000,photo:20000});setPayment(d.classes[0].students[1],month,10000,'partial');return d;}
const payload=d=>({month,expectedRevision:d._revision,students:[{classId:'a',sbd:'1'},{classId:'a',sbd:'2'}]});
test('default zeroes billing only, preserves original attendance and actual receipts, can undo exactly',()=>{const d=fixture(),s=d.classes[0].students[0],before=structuredClone(s),paid=structuredClone(d.classes[0].students[1]);const r=resetTuitionDefaults(d,admin,payload(d));assert.equal(r.updated,1);assert.equal(r.skipped,1);assert.equal(s.fees[month].amount,0);assert.equal(sessionsInMonth(s,month),0);assert.deepEqual(s.attendanceRecords,before.attendanceRecords);assert.deepEqual(d.classes[0].students[1],paid);recalculateTuition(s);assert.equal(s.fees[month].amount,0);restoreTuitionDefaults(d,admin,{resetId:r.resetId,expectedRevision:d._revision});assert.deepEqual(s,before);assert.equal(tuitionResetUndo(d,admin).length,0);});
test('attendance sync restores the saved fee calculation after reset and preserves attendance',()=>{const d=fixture(),s=d.classes[0].students[0];resetTuitionDefaults(d,admin,payload(d));s.attendanceRecords.push({date:'2026-10-02',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'});recalculateTuition(s);assert.equal(sessionsInMonth(s,month),0);const result=syncTuitionAttendance(d,admin,payload(d));assert.equal(result.restored,1);assert.equal(sessionsInMonth(s,month),2);assert.equal(s.fees[month].amount,220000);assert.equal(s.fees[month].calculation.rate,100000);assert.equal(s.fees[month].resetToDefault,undefined);recalculateSelectedTuition(d,admin,payload(d));assert.equal(s.fees[month].amount,220000);});
test('sync recovers a zero-rate invoice even after an earlier sync cleared the reset marker',()=>{const d=fixture(),c=d.classes[0],s=c.students[0];resetTuitionDefaults(d,admin,payload(d));c.tuitionRate=0;setTuition(s,month,{rate:0,photo:0});assert.equal(s.fees[month].amount,0);assert.equal(s.fees[month].resetToDefault,undefined);const result=syncTuitionAttendance(d,admin,payload(d));assert.equal(result.restored,1);assert.equal(sessionsInMonth(s,month),1);assert.equal(s.fees[month].amount,120000);assert.equal(s.fees[month].calculation.rate,100000);});
test('manual recalculation also recovers zeroed fee from reset snapshot',()=>{const d=fixture(),c=d.classes[0],s=c.students[0];resetTuitionDefaults(d,admin,payload(d));c.tuitionRate=0;setTuition(s,month,{rate:0,photo:0});const result=recalculateSelectedTuition(d,admin,payload(d));assert.equal(result.updated,1);assert.equal(s.fees[month].amount,120000);assert.equal(s.fees[month].calculation.rate,100000);});
test('undo rejects edited money atomically and backups stay private',()=>{const d=fixture(),r=resetTuitionDefaults(d,admin,payload(d));assert.equal(tuitionResetUndo(d,{role:'teacher'}).length,0);d.classes[0].students[0].fees[month].paymentNote='new';const before=structuredClone(d);assert.throws(()=>restoreTuitionDefaults(d,admin,{resetId:r.resetId,expectedRevision:d._revision}),/đã được sửa/);assert.deepEqual(d,before);assert.throws(()=>resetTuitionDefaults(d,{role:'teacher'},payload(d)),/quản trị/);assert.throws(()=>resetTuitionDefaults(d,admin,{...payload(d),expectedRevision:-1}),/thay đổi/);});
test('hosted reset/restore protect data, conceal private snapshots and export styled workbook',async()=>{let d=fixture();const store={read:async()=>structuredClone(d),mutate:async fn=>{d=fn(structuredClone(d));return structuredClone(d)}};const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,call=(path,data,cookie)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});try{assert.equal((await call('/api/tuition/defaults',payload(d))).status,401);const login=await call('/api/login',{role:'admin',username:'admin',password:'admin-test-123456'}),cookie=login.headers.get('set-cookie').split(';')[0];const before=structuredClone(d.classes[0].students[0].fees);const reset=await call('/api/tuition/defaults',payload(d),cookie);assert.equal(reset.status,200);const body=await reset.json();assert.equal(body.summary.updated,1);assert.equal(body.view._tuitionResets,undefined);assert.equal(body.view.tuitionResetUndo.length,1);const restore=await call('/api/tuition/defaults/restore',{resetId:body.summary.resetId,expectedRevision:d._revision},cookie);assert.equal(restore.status,200);assert.deepEqual(d.classes[0].students[0].fees,before);const excel=await call('/api/reports/export',{kind:'fees',classIds:['a'],month},cookie);assert.equal(excel.status,200);assert.match(excel.headers.get('content-disposition'),/BANG_HOC_PHI_LOP_8A/);assert.equal(Buffer.from(await excel.arrayBuffer()).subarray(0,2).toString(),'PK');}finally{await new Promise(r=>server.close(r))}});

test('recalculate after reset restores the saved per-student rate when class rate is missing',()=>{const d=fixture(),c=d.classes[0],s=c.students[0];delete c.tuitionRate;resetTuitionDefaults(d,admin,payload(d));s.attendanceRecords.push({date:'2026-10-02',session:'1',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'});syncTuitionAttendance(d,admin,payload(d));const result=recalculateSelectedTuition(d,admin,payload(d));assert.equal(result.updated,1);assert.equal(s.fees[month].amount,220000);assert.equal(s.fees[month].calculation.rate,100000);assert.equal(s.fees[month].resetToDefault,undefined);});


test('November class billing recovery backfills legacy teacher roles and ignores stale zero overrides',()=>{
 const d=emptyState('admin-test-123456');
 d.accounts=[{username:'legacy-teacher',role:'teacher'},{username:'legacy-admin',role:'admin'}];
 const teacherRecord={date:'2026-11-03',session:'1',status:'Có mặt',recordedBy:'legacy-teacher',billingMonth:'Tháng 12/2026'};
 const adminRecord={date:'2026-11-04',session:'1',status:'Có mặt',recordedBy:'legacy-admin'};
 const unknownRecord={date:'2026-11-05',session:'1',status:'Có mặt',recordedBy:'deleted-account'};
 const decemberRecord={date:'2026-12-02',session:'1',status:'Có mặt',recordedBy:'legacy-teacher'};
 const student9={sbd:'9A3-01',name:'An',enrolledAt:'2026-11-01',attendanceRecords:[structuredClone(teacherRecord),structuredClone(adminRecord),structuredClone(unknownRecord),structuredClone(decemberRecord)],fees:{'Tháng 11/2026':{amount:0,status:'Chưa đóng',paidAmount:0,resetToDefault:true,billingAttendanceOverride:0}}};
 const student11={sbd:'11A2-01',name:'Bình',enrolledAt:'2026-11-01',attendanceRecords:[{date:'2026-11-06',session:'1',status:'Có mặt',recordedBy:'legacy-teacher'}],fees:{}};
 d.classes=[
  {id:'class-9a3',name:'9A3',tuitionRate:100000,students:[student9]},
  {id:'class-11a2',name:'11A2',tuitionRate:80000,students:[student11]}
 ];
 const beforeStatuses=[student9.attendanceRecords.map(r=>({date:r.date,status:r.status,session:r.session})),student11.attendanceRecords.map(r=>({date:r.date,status:r.status,session:r.session}))];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(result.repairedRoles,3);
 assert.equal(result.recalculatedStudents,2);
 assert.equal(student9.attendanceRecords[0].recordedRole,'teacher');
 assert.equal(student9.attendanceRecords[0].billingMonth,'Tháng 11/2026');
 assert.equal(student9.attendanceRecords[1].recordedRole,'admin');
 assert.equal(student9.attendanceRecords[2].recordedRole,undefined);
 assert.equal(student9.attendanceRecords[3].recordedRole,undefined);
 assert.equal(student9.fees['Tháng 11/2026'].calculation.sessions,1);
 assert.equal(student9.fees['Tháng 11/2026'].amount,100000);
 assert.equal(student11.attendanceRecords[0].recordedRole,'teacher');
 assert.equal(student11.fees['Tháng 11/2026'].calculation.sessions,1);
 assert.equal(student11.fees['Tháng 11/2026'].amount,80000);
 assert.deepEqual([student9.attendanceRecords.map(r=>({date:r.date,status:r.status,session:r.session})),student11.attendanceRecords.map(r=>({date:r.date,status:r.status,session:r.session}))],beforeStatuses);
});


test('center-wide November recovery API returns refreshed portal view for all classes',async()=>{
 let d=emptyState('admin-test-123456');
 d.classes=[
  {id:'a',name:'9A3',tuitionRate:40000,students:[{sbd:'9A3-01',name:'An',enrolledAt:'2026-11-01',fees:{},attendanceRecords:[{date:'2026-11-02',session:'1',status:'Có mặt',recordedBy:'legacy-teacher'}]}]},
  {id:'b',name:'11A2',tuitionRate:50000,students:[{sbd:'11A2-01',name:'Bình',enrolledAt:'2026-11-01',fees:{},attendanceRecords:[{date:'2026-11-03',session:'1',status:'Có mặt',recordedBy:'legacy-teacher'}]}]}
 ];
 d.accounts.push({username:'legacy-teacher',role:'teacher'});
 const store={read:async()=>structuredClone(d),mutate:async fn=>{d=fn(structuredClone(d));return structuredClone(d)}};
 const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,data,cookie)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});
 try{
  const login=await call('/api/login',{role:'admin',username:'admin',password:'admin-test-123456'});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const response=await call('/api/tuition/restore-center-november',{},cookie);
  assert.equal(response.status,200);
  const body=await response.json();
  assert.ok(body.view);
  assert.equal(body.summary.recalculatedStudents,2);
  assert.equal(body.view.classes.find(c=>c.id==='a').students[0].fees['Tháng 11/2026'].amount,40000);
  assert.equal(body.view.classes.find(c=>c.id==='b').students[0].fees['Tháng 11/2026'].amount,50000);
  assert.equal(d.classes[0].students[0].attendanceRecords[0].recordedRole,'teacher');
  assert.equal(d.classes[1].students[0].attendanceRecords[0].recordedRole,'teacher');
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('admin November-December tuition audit is read-only and reports exact November carry sources',async()=>{
 const futureDueDate=new Date(Date.now()+7*86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
 let d=emptyState('admin-test-123456'),mutations=0;
 d.classes=[{id:'a',name:'9A3',students:[
  {sbd:'PRIVATE-1',name:'Không được lộ tên',attendanceRecords:[{date:'2026-11-03',status:'Có mặt',recordedRole:'teacher'},{date:'2026-12-03',status:'Có mặt',recordedRole:'teacher'}],fees:{
   'Tháng 11/2026':{amount:100,status:'Quá hạn',paidAmount:25,transferredTo:'Tháng 12/2026',reminder:{dueDate:futureDueDate}},
   'Tháng 12/2026':{amount:200,status:'Chưa đóng',paidAmount:50,calculation:{version:2,sources:[{month:'Tháng 11/2026',amount:75}]}}
  }},
  {sbd:'PRIVATE-2',name:'Tên riêng thứ hai',attendanceRecords:[],fees:{
   'Tháng 11/2026':{amount:50,status:'Chưa đóng',paidAmount:0,reminder:{dueDate:'2026-11-30'}},
   'Tháng 12/2026':{amount:50,status:'Chưa đóng',paidAmount:0,calculation:{version:2,sources:[]}}
  }}
 ]}];
 const before=structuredClone(d);
 const store={read:async()=>structuredClone(d),mutate:async fn=>{mutations++;d=fn(structuredClone(d));return structuredClone(d)}};
 const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const denied=await fetch(base+'/api/tuition/audit-november-december');
  assert.equal(denied.status,403);
  const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'admin',username:'admin',password:'admin-test-123456'})});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const response=await fetch(base+'/api/tuition/audit-november-december',{headers:{Cookie:cookie}});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.readOnly,true);
  assert.equal(body.classes[0].november.invoiceAmount,150);
  assert.equal(body.classes[0].november.actuallyPaid,25);
  assert.equal(body.classes[0].november.remainingBalance,125);
  assert.equal(body.classes[0].november.studentsTransferredToDecember,1);
  assert.equal(body.classes[0].november.overdueStudents,1);
  assert.equal(body.classes[0].november.notOverdueStudents,1);
  assert.equal(body.classes[0].november.transferredAndOverdue,0);
  assert.equal(body.classes[0].november.transferredButNotOverdue,1);
  assert.equal(body.classes[0].november.overdueButNotTransferred,1);
  assert.deepEqual(body.classes[0].november.transferredDueDateCounts,{[futureDueDate]:1});

  assert.equal(body.classes[0].december.invoiceAmount,250);
  assert.equal(body.classes[0].december.actuallyPaid,50);
  assert.equal(body.classes[0].december.remainingBalance,200);
  assert.equal(body.classes[0].december.studentsWithNovemberSource,1);
  assert.equal(body.classes[0].december.novemberSourceAmount,75);
  assert.equal(JSON.stringify(body).includes('PRIVATE-1'),false);
  assert.equal(JSON.stringify(body).includes('Không được lộ tên'),false);
  assert.equal(mutations,0);
  assert.deepEqual(d,before);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('November restoration recovers a closed class cycle invoice and payments from tuitionCycleHistory',()=>{
 const d=emptyState('admin-test-123456');
 const attendanceRecords=Array.from({length:9},(_,i)=>({
  date:'2026-11-'+String(i+1).padStart(2,'0'),session:'1',status:'Có mặt',
  recordedBy:'legacy-teacher',recordedRole:'teacher',billingMonth:'Tháng 12/2026',tuitionCycleClosed:true
 }));
 const historicalFee={amount:0,status:'Chưa đóng',paidAmount:0,resetToDefault:true,
  calculation:{version:2,mode:'attendance',rate:0,photo:0,otherFee:0,otherLabel:'Khoản thu khác',openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:0,tuition:0,netTuition:0,photoCharge:0,discount:0,arrears:0,sources:[],amount:0}};
 const student={sbd:'9A3-NEW',name:'An',enrolledAt:'2026-12-02',attendanceRecords,fees:{'Tháng 11/2026':{...historicalFee}},
  tuitionCycleHistory:[{id:'old-cycle',classId:'class-9a3',className:'9A3',studentSbd:'9A3-OLD',startedAt:'2026-10-01',endedAt:'2026-11-30',
   fees:{'Tháng 11/2026':historicalFee}}]};
 d.accounts=[{username:'legacy-teacher',role:'teacher'}];
 d._tuitionResets=[{id:'reset-old-cycle',month:'Tháng 11/2026',students:[{classId:'class-9a3',sbd:'9A3-OLD',before:{'Tháng 11/2026':{
  amount:370000,status:'Chưa đóng',paidAmount:50000,paymentDate:'2026-11-20',paymentNote:'Đã thu một phần',
  calculation:{version:2,mode:'attendance',rate:40000,photo:10000,otherFee:0,otherLabel:'Khoản thu khác',openingDebt:0,discountType:'none',discountValue:0,carry:true,sessions:9,tuition:360000,netTuition:360000,photoCharge:10000,discount:0,arrears:0,sources:[],amount:370000}
 }}}]}];
 d.classes=[{id:'class-9a3',name:'9A3',tuitionRate:0,tuitionPhoto:0,students:[student]},{id:'class-11a2',name:'11A2',tuitionRate:40000,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 const fee=student.fees['Tháng 11/2026'];
 assert.equal(result.recalculatedStudents,1);
 assert.equal(student.attendanceRecords.every(row=>row.tuitionCycleClosed===true),true);
 assert.equal(fee.billingAttendanceOverride,9);
 assert.equal(fee.calculation.sessions,9);
 assert.equal(fee.calculation.rate,40000);
 assert.equal(fee.amount,370000);
 assert.equal(fee.paidAmount,50000);
 assert.equal(fee.paymentNote,'Đã thu một phần');
 assert.equal(fee.status,'Chưa đóng');
 assert.equal(result.historicalRestoredStudents,1);
 assert.equal(result.historicalSessions,9);
 // Re-running the same recovery must not duplicate sessions or payments.
 const again=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(again.recalculatedStudents,1);
 assert.equal(student.fees['Tháng 11/2026'].calculation.sessions,9);
 assert.equal(student.fees['Tháng 11/2026'].amount,370000);
 assert.equal(student.fees['Tháng 11/2026'].paidAmount,50000);
});

test('November restoration does not charge December entrants for a closed previous-class attendance cycle',()=>{
 const d=emptyState('admin-test-123456');
 const student={sbd:'NEW-01',name:'New',enrolledAt:'2026-12-02',attendanceRecords:[{date:'2026-11-20',session:'1',status:'Có mặt',recordedRole:'teacher',tuitionCycleClosed:true}],fees:{}};
 d.classes=[{id:'class-9a3',name:'9A3',tuitionRate:40000,students:[student]},{id:'class-11a2',name:'11A2',tuitionRate:40000,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(result.recalculatedStudents,0);
 assert.equal(student.fees['Tháng 11/2026'],undefined);
});


test('November recovery runs once during store initialization and records a private marker',async()=>{
 let d=emptyState('admin-test-123456');
 d.classes=[{id:'a2',name:'9A2',students:[]},{id:'a',name:'9A3',students:[]},{id:'b',name:'11A2',students:[]}];
 let mutations=0;
 const fakeStore={
  read:async()=>structuredClone(d),
  mutate:async fn=>{mutations++;d=fn(structuredClone(d));return structuredClone(d);}
 };
 const summary=await restoreNovemberTuitionOnce(fakeStore);
 assert.equal(summary.classes.length,3);
 assert.deepEqual(summary.classes.map(row=>row.className),['9A2','9A3','11A2']);
 assert.ok(d._tuitionRecoveryMigrations.november2026ClosedCycle);
 assert.ok(d._tuitionRecoveryMigrations.november2026ClosedCycleAttempt);
 assert.equal(d._tuitionRecoveryMigrations.november2026ClosedCycleAttempt.needsRate,0);
 assert.equal(mutations,1);
 assert.equal(await restoreNovemberTuitionOnce(fakeStore),null);
 assert.equal(mutations,1);
});


test('November startup recovery remains retryable when a historical student rate is missing',async()=>{
 let d=emptyState('admin-test-123456');
 d.classes=[
  {id:'a',name:'9A3',tuitionRate:0,students:[{sbd:'A1',name:'An',attendanceRecords:[{date:'2026-11-03',session:'1',status:'Có mặt',recordedRole:'teacher'}],fees:{}}]},
  {id:'b',name:'11A2',tuitionRate:0,students:[]}
 ];
 const store={
  read:async()=>structuredClone(d),
  mutate:async fn=>{const next=fn(structuredClone(d));d=next;return structuredClone(next);}
 };
 const summary=await restoreNovemberTuitionOnce(store);
 assert.equal(summary.needsRate,1);
 assert.equal(d._tuitionRecoveryMigrations?.november2026ClosedCycle,undefined);
 assert.equal(d._tuitionRecoveryMigrations?.november2026ClosedCycleAttempt?.needsRate,1);
});


test('health endpoint reports only aggregated November recovery status',async()=>{
 const d=emptyState('admin-test-123456');
 d._tuitionRecoveryMigrations={november2026ClosedCycleV2:{version:2,
  restoredAt:'2026-12-02T13:00:00.000Z',
  classes:[{classId:'private-a',className:'9A3',recalculatedStudents:12,historicalRestoredStudents:5,historicalSessions:45},{classId:'private-b',className:'11A2',recalculatedStudents:8,historicalRestoredStudents:3,historicalSessions:18}]
 }};
 const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store:{read:async()=>structuredClone(d),mutate:async fn=>{d=fn(structuredClone(d));return structuredClone(d)}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health');
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.tuitionRecovery.completed,true);
  assert.equal(body.tuitionRecovery.recalculatedStudents,20);
  assert.equal(body.tuitionRecovery.historicalSessions,63);
  assert.deepEqual(body.tuitionRecovery.classes.map(row=>row.className),['9A3','11A2']);
  assert.equal(JSON.stringify(body).includes('private-a'),false);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('health endpoint reports incomplete recovery attempt and missing rates without exposing student identifiers',async()=>{
 const d=emptyState('admin-test-123456');
 d._tuitionRecoveryMigrations={november2026ClosedCycleAttempt:{
  attemptedAt:'2026-12-02T13:00:00.000Z',needsRate:2,repairedRoles:6,changedRecords:9,
  classes:[{classId:'private-a',className:'9A3',recalculatedStudents:4,historicalRestoredStudents:2,historicalSessions:18,needsRate:1,changedRecords:5},{classId:'private-b',className:'11A2',recalculatedStudents:3,historicalRestoredStudents:1,historicalSessions:12,needsRate:1,changedRecords:4}]
 }};
 const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store:{read:async()=>structuredClone(d),mutate:async fn=>{d=fn(structuredClone(d));return structuredClone(d)}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health');
  const body=await response.json();
  assert.equal(body.tuitionRecovery.completed,false);
  assert.equal(body.tuitionRecovery.attempted,true);
  assert.equal(body.tuitionRecovery.needsRate,2);
  assert.equal(body.tuitionRecovery.recalculatedStudents,7);
  assert.equal(body.tuitionRecovery.historicalSessions,30);
  assert.equal(JSON.stringify(body).includes('private-a'),false);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('November recovery records the exact safe reason when the required class name is missing',async()=>{
 let d=emptyState('admin-test-123456');
 d.classes=[{id:'other',name:'8A',students:[]}];
 const store={
  read:async()=>structuredClone(d),
  mutate:async fn=>{d=fn(structuredClone(d));return structuredClone(d);}
 };
 await assert.rejects(()=>restoreNovemberTuitionOnce(store),/11A2/);
 assert.match(d._tuitionRecoveryMigrations.november2026ClosedCycleError.message,/11A2/);
 assert.equal(d._tuitionRecoveryMigrations.november2026ClosedCycle,undefined);
});


test('health checks report November recovery state without triggering any tuition mutation',async()=>{
 let d=emptyState('admin-test-123456'),mutations=0;
 d.classes=[{id:'a',name:'9A3',students:[]},{id:'b',name:'11A2',students:[]}];
 const store={
  ready:()=>true,
  read:async()=>structuredClone(d),
  mutate:async fn=>{mutations++;d=fn(structuredClone(d));return structuredClone(d);}
 };
 const server=createPortalServer({env:{SESSION_SECRET:'s'.repeat(64)},store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/api/health';
  const first=await (await fetch(url)).json();
  assert.equal(first.tuitionRecovery.completed,false);
  assert.equal(first.tuitionRecovery.attempted,false);
  assert.equal(mutations,0);
  assert.equal(d._tuitionRecoveryMigrations?.november2026ClosedCycleV3,undefined);
  const second=await (await fetch(url)).json();
  assert.equal(second.tuitionRecovery.completed,false);
  assert.equal(second.tuitionRecovery.attempted,false);
  assert.equal(mutations,0);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('November recovery recalculates only the unpaid November invoice and preserves payments plus December ledger',()=>{
 const d=emptyState('admin-test-123456');
 const attendanceRecords=['2026-11-03','2026-11-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:'Tháng 11/2026'}));
 const december={amount:90000,status:'Đã đóng',paidAmount:90000,paymentDate:'2026-12-01',paymentNote:'Đã thu tháng 12',
  calculation:{version:2,mode:'attendance',rate:45000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:true,sessions:2,tuition:90000,amount:90000,sources:[]}};
 const student={sbd:'PARTIAL-01',name:'Partial',attendanceRecords,fees:{
  'Tháng 11/2026':{amount:50000,status:'Quá hạn',paidAmount:25000,paymentDate:'2026-11-20',paymentNote:'Đã thu một phần',
   calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:1,tuition:50000,amount:50000,sources:[]}},
  'Tháng 12/2026':december
 }};
 const decemberBefore=structuredClone(student.fees['Tháng 12/2026']);
 d.classes=[{id:'a',name:'9A3',tuitionRate:0,students:[student]},{id:'b',name:'11A2',tuitionRate:0,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 const november=student.fees['Tháng 11/2026'];
 assert.equal(november.amount,100000);
 assert.equal(november.paidAmount,25000);
 assert.equal(november.paymentDate,'2026-11-20');
 assert.equal(november.paymentNote,'Đã thu một phần');
 assert.equal(november.status,'Quá hạn');
 assert.equal(november.calculation.sessions,2);
 assert.deepEqual(student.fees['Tháng 12/2026'],decemberBefore);
 assert.equal(result.recalculatedStudents,1);
});

test('November recovery leaves a fully paid invoice and all other months untouched',()=>{
 const d=emptyState('admin-test-123456');
 const paidFee={amount:100000,status:'Đã đóng',paidAmount:100000,paymentDate:'2026-11-20',paymentNote:'Thu đủ',
  calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:2,tuition:100000,amount:100000,sources:[]}};
 const student={sbd:'PAID-01',name:'Paid',
  attendanceRecords:['2026-11-03','2026-11-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:'Tháng 11/2026'})),
  fees:{'Tháng 11/2026':paidFee}};
 const before=structuredClone(student.fees['Tháng 11/2026']);
 d.classes=[{id:'a',name:'9A3',tuitionRate:50000,students:[student]},{id:'b',name:'11A2',tuitionRate:50000,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.deepEqual(student.fees['Tháng 11/2026'],before);
 assert.equal(result.protectedPaidStudents,1);
 assert.equal(result.recalculatedStudents,0);
});

test('November recovery never reopens or recalculates an invoice already transferred to December',()=>{
 const d=emptyState('admin-test-123456');
 const november={amount:100000,status:'Quá hạn',paidAmount:0,transferredTo:'Tháng 12/2026',
  calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:2,tuition:100000,amount:100000,sources:[]}};
 const december={amount:100000,status:'Quá hạn',paidAmount:0,transferredTo:'Tháng 01/2027',
  calculation:{version:2,mode:'attendance',rate:0,photo:0,otherFee:0,openingDebt:100000,forceOpeningDebt:true,discountType:'none',discountValue:0,carry:true,sessions:0,tuition:0,amount:100000,sources:[{month:'Tháng 11/2026',amount:100000}]}};
 const student={sbd:'TRANSFER-01',name:'Transferred',
  attendanceRecords:['2026-11-03','2026-11-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:'Tháng 11/2026'})),
  fees:{'Tháng 11/2026':november,'Tháng 12/2026':december}};
 const before=structuredClone(student.fees);
 d.classes=[{id:'a',name:'9A3',tuitionRate:50000,students:[student]},{id:'b',name:'11A2',tuitionRate:50000,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.deepEqual(student.fees,before);
 assert.equal(result.protectedTransferredStudents,1);
 assert.equal(result.recalculatedStudents,0);
});


test('November unpaid but not overdue balance is not carried into December during recovery',()=>{
 const d=emptyState('admin-test-123456');
 const student={sbd:'NOT-OVERDUE-01',name:'Not overdue',enrolledAt:'2026-11-01',
  attendanceRecords:['2026-11-03','2026-11-10','2026-12-03','2026-12-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:date.startsWith('2026-11')?'Tháng 11/2026':'Tháng 12/2026'})),
  fees:{
   'Tháng 11/2026':{amount:50000,status:'Chưa đóng',paidAmount:0,calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:1,tuition:50000,amount:50000,sources:[]}},
   'Tháng 12/2026':{amount:100000,status:'Chưa đóng',paidAmount:0,calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:true,sessions:2,tuition:100000,amount:100000,sources:[]}}
  }
 };
 d.classes=[{id:'a',name:'9A3',tuitionRate:0,students:[student]},{id:'b',name:'11A2',tuitionRate:0,students:[]}];
 restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(student.fees['Tháng 11/2026'].amount,100000);
 assert.equal(student.fees['Tháng 11/2026'].status,'Chưa đóng');
 assert.equal(student.fees['Tháng 12/2026'].calculation.arrears,0);
 assert.equal(student.fees['Tháng 12/2026'].amount,100000);
 assert.deepEqual(student.fees['Tháng 12/2026'].calculation.sources,[]);
 assert.equal(student.fees['Tháng 11/2026'].transferredTo,undefined);
});

test('November overdue debt carries to December once after subtracting November receipts',()=>{
 const d=emptyState('admin-test-123456');
 const student={sbd:'OVERDUE-01',name:'Overdue',enrolledAt:'2026-11-01',
  attendanceRecords:['2026-11-03','2026-11-10','2026-12-03','2026-12-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:date.startsWith('2026-11')?'Tháng 11/2026':'Tháng 12/2026'})),
  fees:{
   'Tháng 11/2026':{amount:50000,status:'Quá hạn',paidAmount:25000,paymentDate:'2026-11-20',paymentNote:'Đợt 1',calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:1,tuition:50000,amount:50000,sources:[]}},
   'Tháng 12/2026':{amount:100000,status:'Chưa đóng',paidAmount:0,calculation:{version:2,mode:'attendance',rate:50000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:true,sessions:2,tuition:100000,amount:100000,sources:[]}}
  }
 };
 d.classes=[{id:'a',name:'9A3',tuitionRate:0,students:[student]},{id:'b',name:'11A2',tuitionRate:0,students:[]}];
 restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(student.fees['Tháng 11/2026'].amount,100000);
 assert.equal(student.fees['Tháng 11/2026'].paidAmount,25000);
 assert.equal(student.fees['Tháng 11/2026'].status,'Quá hạn');
 assert.equal(student.fees['Tháng 12/2026'].calculation.arrears,75000);
 assert.equal(student.fees['Tháng 12/2026'].amount,175000);
 assert.equal(student.fees['Tháng 11/2026'].transferredTo,'Tháng 12/2026');
 assert.deepEqual(student.fees['Tháng 12/2026'].calculation.sources,[{month:'Tháng 11/2026',amount:75000}]);
});


test('November recovery repairs a derived transfer to an unpaid December invoice and refreshes only that carry invoice',()=>{
 const d=emptyState('admin-test-123456');
 const student={sbd:'LINK-01',name:'Linked',
  attendanceRecords:['2026-11-03','2026-11-10'].map(date=>({date,session:'1',status:'Có mặt',recordedRole:'teacher',billingMonth:'Tháng 11/2026'})),
  fees:{
   'Tháng 11/2026':{amount:10000,status:'Quá hạn',paidAmount:0,transferredTo:'Tháng 12/2026',
    calculation:{version:2,mode:'attendance',rate:25000,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:false,sessions:1,tuition:25000,amount:10000,sources:[]}},
   'Tháng 12/2026':{amount:10000,status:'Chưa đóng',paidAmount:0,
    calculation:{version:2,mode:'attendance',rate:0,photo:0,otherFee:0,openingDebt:0,discountType:'none',discountValue:0,carry:true,sessions:0,tuition:0,amount:10000,sources:[{month:'Tháng 11/2026',amount:10000}]}}
  }};
 d.classes=[{id:'a',name:'9A3',tuitionRate:0,students:[student]},{id:'b',name:'11A2',tuitionRate:0,students:[]}];
 const result=restoreClassAttendanceBillingMonths(d,admin,{restoreBothAffectedClasses:true});
 assert.equal(student.fees['Tháng 11/2026'].amount,50000);
 assert.equal(student.fees['Tháng 11/2026'].calculation.sessions,2);
 assert.equal(student.fees['Tháng 12/2026'].amount,50000);
 assert.equal(student.fees['Tháng 12/2026'].calculation.arrears,50000);
 assert.deepEqual(student.fees['Tháng 12/2026'].calculation.sources,[{month:'Tháng 11/2026',amount:50000}]);
 assert.equal(student.fees['Tháng 11/2026'].transferredTo,'Tháng 12/2026');
 assert.equal(result.repairedTransferredStudents,1);
 assert.equal(result.protectedTransferredStudents,0);
 assert.equal(result.recalculatedStudents,1);
});

test('V4 recovery runs once even when earlier V1-V3 completion markers already exist',async()=>{
 let d=emptyState('admin-test-123456');
 d.classes=[{id:'a',name:'9A3',students:[]},{id:'b',name:'11A2',students:[]}];
 d._tuitionRecoveryMigrations={november2026ClosedCycle:{restoredAt:'2026-12-02T13:00:00.000Z',classes:[]}};
 let mutations=0;
 const store={read:async()=>structuredClone(d),mutate:async fn=>{mutations++;d=fn(structuredClone(d));return structuredClone(d);}};
 const summary=await restoreNovemberTuitionOnce(store);
 assert.equal(summary.classes.length,2);
 assert.equal(d._tuitionRecoveryMigrations.november2026ClosedCycleV2.version,2);
 assert.equal(d._tuitionRecoveryMigrations.november2026ClosedCycleV3.version,3);
 assert.equal(mutations,1);
 assert.equal(await restoreNovemberTuitionOnce(store),null);
 assert.equal(mutations,1);
});
