import {test} from 'node:test';import assert from 'node:assert/strict';
import {emptyState,passwordHash,importCenterRoster,transferCenterStudent,requestStudentTransfer,reviewStudentTransfer,approveEnrollments,undoCenterRoster,createPortalServer} from '../portal-server.mjs';
import {listFamilyAccounts,manageFamilyAccount,revealFamilyPassword} from '../family-accounts.mjs';
import {setTuition,setPayment} from '../tuition.mjs';
const admin={role:'admin',username:'admin'},teacher={role:'teacher',username:'teacher',account:{id:'t1'}},secret='x'.repeat(64);
function fixture(){const d=emptyState('admin123456');d.classes=[{id:'a',name:'8A',grade:'8',teacherId:'t1',students:[{sbd:'K8A02',name:'Old pupil',dob:'01/01/2013',fees:{},attendanceRecords:[]}]},{id:'b',name:'9B',grade:'9',teacherId:'t1',students:[{sbd:'K9B01',name:'Other class',fees:{},attendanceRecords:[]}]}];d.accounts.push({id:'t1',role:'teacher',username:'teacher'});d._auth.teacher=passwordHash('teacher123');d._auth['student:a:K8A02']=passwordHash('original123');return d;}
const row=(name,sbd)=>({name,sbd,fields:['name']});
for(const mode of ['update','append'])test(mode+': duplicate file SBD allocates consecutive global numbers, reports warnings, never overwrites another name',()=>{
 const d=fixture(),old=structuredClone(d.classes[0].students[0]),hash=d._auth['student:a:K8A02'];
 const summary=importCenterRoster(d,admin,{classId:'a',mode,rows:[row('New A','K8A02'),row('New B','K8A02'),row('New C','K9B01')]});
 assert.equal(summary.added,3);assert.equal(summary.updated,0);assert.equal(summary.warnings.length,3);assert.deepEqual(d.classes[0].students[0],old);assert.equal(d._auth['student:a:K8A02'],hash);assert.deepEqual(d.classes[0].students.slice(1).map(s=>s.sbd),['K8A03','K8A04','K8A05']);assert.equal(summary.warnings[1].assignedSbd,'K8A04');
 const again=importCenterRoster(d,admin,{classId:'a',mode,rows:[row('New A','K8A02')]});assert.equal(again.skipped,1);assert.equal(d.classes[0].students.length,4);
 undoCenterRoster(d,admin,{classId:'a',batchId:summary.batchId});assert.deepEqual(d.classes[0].students,[old]);
});
test('teacher duplicate identifiers reserve separate numbers; approval retains reservation and repeats do not create duplicate proposals',()=>{
 const d=fixture();const input={classId:'a',mode:'update',rows:[row('New A','K8A02'),row('New B','K8A02')]};const r=importCenterRoster(d,teacher,input);assert.equal(r.warnings.length,2);assert.deepEqual(d.enrollmentApplications.map(a=>a.proposedSbd),['K8A03','K8A04']);assert.equal(d.classes[0].students.length,1);importCenterRoster(d,teacher,input);assert.equal(d.enrollmentApplications.length,2);approveEnrollments(d,admin,d.enrollmentApplications.map(a=>({id:a.id,classId:'a'})));assert.deepEqual(d.classes[0].students.map(s=>s.sbd),['K8A02','K8A03','K8A04']);
});
test('explicit single-profile edit changes only the selected pupil and never changes assigned SBD',()=>{
 const d=fixture(),hash=d._auth['student:a:K8A02'];importCenterRoster(d,admin,{classId:'a',mode:'update',editSbd:'K8A02',rows:[row('Corrected name','K9B01')]});assert.equal(d.classes[0].students.length,1);assert.equal(d.classes[0].students[0].name,'Corrected name');assert.equal(d.classes[0].students[0].sbd,'K8A02');assert.equal(d.classes[1].students[0].name,'Other class');assert.equal(d._auth['student:a:K8A02'],hash);assert.throws(()=>importCenterRoster(d,admin,{classId:'a',mode:'update',editSbd:'K8A02',rows:[row('A',''),row('B','')]}),/đúng một/);
});
test('transfer changes class prefix, resets active tuition, preserves fee history and passwords, and rejects stale/unauthorized updates',()=>{
 const d=fixture();for(const role of ['student','parent']){const a=listFamilyAccounts(d,admin,['a'],secret).rows.find(r=>r.role===role);manageFamilyAccount(d,admin,['a'],secret,{...a,action:'save',password:role+'123',username:'K8A02'},passwordHash);}
 d.gradeBook=[{id:'g',classId:'a',sbd:'K8A02',score:8}];d.classes[0].students[0].fees={'10/2026':{amount:500}};const input={classId:'a',sbd:'K8A02',targetClassId:'b',name:'Old pupil',expectedRevision:d._revision};const before=structuredClone(d);
 assert.throws(()=>transferCenterStudent(d,teacher,input,secret),/Chỉ quản trị/);assert.throws(()=>transferCenterStudent(d,admin,{...input,expectedRevision:0},secret),/vừa thay đổi/);assert.deepEqual(d,before);
 transferCenterStudent(d,admin,input,secret);assert.equal(d.classes[0].students.length,0);const pupil=d.classes[1].students.find(s=>s.sbd==='K9B02');assert.deepEqual(pupil.fees,{});assert.equal(pupil.pendingTuitionDebt,undefined);assert.equal(pupil.tuitionCycleHistory.at(-1).fees['10/2026'].amount,500);assert.equal(pupil.tuitionCycleHistory.at(-1).summary.outstanding,500);assert.equal(d.gradeBook[0].classId,'b');for(const role of ['student','parent']){assert.equal(d._auth[role+':a:K8A02'],undefined);const a=listFamilyAccounts(d,admin,['b'],secret).rows.find(r=>r.sbd==='K9B02'&&r.role===role);assert.equal(a.username,role==='parent'?'PHK9B02':'K9B02');assert.equal(revealFamilyPassword(d,admin,['b'],secret,a).password,role+'123');}
 // Resetting the student's password during a transfer must leave the parent's password intact.
 transferCenterStudent(d,admin,{classId:'b',sbd:'K9B02',targetClassId:'a',name:'Edited pupil',password:'newpass123',expectedRevision:d._revision},secret);const accounts=listFamilyAccounts(d,admin,['a'],secret).rows;assert.equal(revealFamilyPassword(d,admin,['a'],secret,accounts.find(r=>r.role==='student')).password,'newpass123');assert.equal(revealFamilyPassword(d,admin,['a'],secret,accounts.find(r=>r.role==='parent')).password,'parent123');
});
test('HTTP transfer uses current transaction revision and original student credentials work in the destination class',async()=>{
 let d=fixture();const server=createPortalServer({env:{SESSION_SECRET:secret},store:{read:async()=>structuredClone(d),mutate:async fn=>{const next=fn(structuredClone(d));d=next;return structuredClone(d);}}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=(path,body,cookie)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
 try{const login=await post('/api/login',{role:'admin',username:'admin',password:'admin123456'});const cookie=login.headers.get('set-cookie').split(';')[0],input={classId:'a',sbd:'K8A02',targetClassId:'b',name:'Old pupil',expectedRevision:d._revision};assert.equal((await post('/api/students/transfer',input)).status,403);assert.equal((await post('/api/students/transfer',input,cookie)).status,200);const pupil=await post('/api/login',{role:'student',sbd:'K9B02',password:'original123'});assert.equal(pupil.status,200);assert.equal((await pupil.json()).member.cid,'b');}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('teacher transfer waits for director approval; admin can choose to carry unpaid debt into the new class once',()=>{
 const d=fixture();d.classes.push({id:'six',name:'6A',grade:'6',teacherId:'other',students:[{sbd:'K6A01',name:'Already there',fees:{},attendanceRecords:[]}]});
 const actor={...teacher,account:{id:'t1'}},input={classId:'a',sbd:'K8A02',targetClassId:'six',name:'Old pupil'};
 const before=structuredClone(d),request=requestStudentTransfer(d,actor,input);
 assert.equal(request.status,'pending');assert.equal(d.classes[0].students.length,1);assert.equal(d.classes[2].students.length,1);
 assert.throws(()=>requestStudentTransfer(d,actor,input),/đang chờ/);
 assert.throws(()=>reviewStudentTransfer(d,teacher,{requestId:request.id,action:'approve'},secret),/Chỉ quản trị/);
 d.classes[0].students[0].fees={'10/2026':{amount:500}};d.gradeBook=[{id:'g',classId:'a',sbd:'K8A02',score:8}];
 reviewStudentTransfer(d,admin,{requestId:request.id,action:'approve',carryDebt:true},secret);
 assert.equal(d.classes[0].students.length,0);
 const moved=d.classes[2].students.find(p=>p.name==='Old pupil');assert.equal(moved.sbd,'K6A02');assert.deepEqual(moved.fees,{});assert.equal(moved.tuitionCycleHistory.at(-1).fees['10/2026'].amount,500);assert.equal(moved.pendingTuitionDebt,500);
 const november=setTuition(moved,'Tháng 11/2026',{rate:0});assert.equal(november.amount,500);assert.equal(november.calculation.openingDebt,500);assert.equal(moved.pendingTuitionDebt,undefined);setPayment(moved,'Tháng 11/2026',500);const december=setTuition(moved,'Tháng 12/2026',{rate:0});assert.equal(december.amount,0);
 assert.deepEqual(d.gradeBook[0],{id:'g',classId:'six',sbd:'K6A02',score:8});
 assert.equal(d.classTransferRequests[0].status,'approved');
 assert.equal(before.classes[0].students.length,1);
});
test('director can reject teacher transfer requests without moving the student',()=>{
 const d=fixture(),actor={...teacher,account:{id:'t1'}},request=requestStudentTransfer(d,actor,{classId:'a',sbd:'K8A02',targetClassId:'b',name:'Old pupil'});
 reviewStudentTransfer(d,admin,{requestId:request.id,action:'reject'},secret);
 assert.equal(d.classTransferRequests[0].status,'rejected');assert.equal(d.classes[0].students[0].sbd,'K8A02');assert.equal(d.classes[1].students.length,1);
});
