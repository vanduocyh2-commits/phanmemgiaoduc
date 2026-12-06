import {test} from 'node:test';import assert from 'node:assert/strict';import {createPortalServer,emptyState,applyChanges,passwordHash} from '../portal-server.mjs';
export function memoryStore(){let state=emptyState('admin-test-123456');const files=new Map();return {read:async()=>structuredClone(state),mutate:async fn=>{const next=fn(structuredClone(state));state=next;return structuredClone(state)},putFile:async f=>files.set(f.id,f),getFile:async id=>files.get(id)}}
test('hosted authentication, class isolation, server grading and parent read-only access',async()=>{const store=memoryStore();const env={SESSION_SECRET:'a'.repeat(64)};const server=createPortalServer({store,env});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;const call=async(p,{method='GET',data,cookie}={})=>fetch(base+p,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});try{assert.equal((await call('/api/state')).status,401);const login=await call('/api/login',{method:'POST',data:{role:'admin',username:'admin',password:'admin-test-123456'}});assert.equal(login.status,200);const admin=login.headers.get('set-cookie').split(';')[0];const add=await call('/api/state',{method:'PUT',cookie:admin,data:{changes:{accounts:{upsert:[{id:'t1',username:'teacher',password:'teacher123',name:'Teacher',role:'teacher'}],remove:[]},classes:{upsert:[{id:'c1',name:'10A',teacherId:'t1',teacher:'Teacher',students:[{sbd:'S1',name:'Student',password:'student123'}]},{id:'c2',name:'10B',students:[{sbd:'S2',name:'Other',password:'other123'}]}],remove:[]},learningExams:{upsert:[{id:'e1',owner:'teacher',title:'Test',duration:45,answerNotes:'PRIVATE',questions:[{id:'q1',type:'mcq',text:'Question',points:2,answer:'A',options:['A','B','C','D']},{id:'q2',type:'essay',text:'Essay',points:8,answer:'PRIVATE'}]}],remove:[]},assignments:{upsert:[{id:'a1',examId:'e1',classId:'c1',audience:'class'}],remove:[]}}}});assert.equal(add.status,200);assert(!JSON.stringify(await add.json()).includes('student123'));const sl=await call('/api/login',{method:'POST',data:{role:'student',className:'10A',sbd:'S1',password:'student123'}});const sc=sl.headers.get('set-cookie').split(';')[0],sv=await sl.json();assert.equal(sv.view.classes.length,1);assert(!JSON.stringify(sv).includes('PRIVATE'));assert.equal(sv.view.assignments[0].snapshot.questions[0].answer,undefined);const sub=await call('/api/state',{method:'PUT',cookie:sc,data:{changes:{learningSubmissions:{upsert:[{id:'s1',assignmentId:'a1',classId:'c1',sbd:'S1',score:10,status:'graded',details:[{qid:'q1',answer:'A',points:999},{qid:'q2',answer:'My solution',points:999}]}],remove:[]}}}});const data=await sub.json();assert.equal(data.view.learningSubmissions[0].score,null);assert.equal(data.view.learningSubmissions[0].scoreHidden,true);assert(data.view.learningSubmissions[0].details.every(q=>q.points===undefined));assert.equal((await store.read()).learningSubmissions[0].score,2);assert.equal(data.view.learningSubmissions[0].status,'pending');const tl=await call('/api/login',{method:'POST',data:{role:'teacher',username:'teacher',password:'teacher123'}});const tc=tl.headers.get('set-cookie').split(';')[0],tv=await tl.json();assert.equal(tv.view.classes.length,1);assert.equal(tv.view.learningExams[0].answerNotes,'PRIVATE');assert.equal(tv.view.learningSubmissions[0].score,2);const release=await call('/api/state',{method:'PUT',cookie:tc,data:{changes:{assignments:{upsert:[{...tv.view.assignments[0],allowViewScore:true}],remove:[]}}}});assert.equal(release.status,200);const released=await(await call('/api/state',{cookie:sc})).json();assert.equal(released.view.learningSubmissions[0].score,2);assert.equal(released.view.learningSubmissions[0].scoreHidden,false);const denied=await call('/api/state',{method:'PUT',cookie:tc,data:{changes:{classes:{upsert:[{id:'c2',students:[]}],remove:[]}}}});assert.equal(denied.status,400);const pl=await call('/api/login',{method:'POST',data:{role:'parent',className:'10A',sbd:'S1',password:'student123'}});const pc=pl.headers.get('set-cookie').split(';')[0];assert.equal((await call('/api/state',{method:'PUT',cookie:pc,data:{changes:{classes:{upsert:[],remove:['c1']}}}})).status,400);const wrong=await call('/api/login',{method:'POST',data:{role:'admin',username:'admin',password:'wrong'}});assert.equal(wrong.status,401);}finally{await new Promise(r=>server.close(r))}});

test('teacher browser modules are served with JavaScript MIME type, including cache-busted URLs',async()=>{
 const server=createPortalServer({store:memoryStore(),env:{SESSION_SECRET:'m'.repeat(64)}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const scope=await fetch(base+'/teacher-scope.mjs?v=cache-test');
  assert.equal(scope.status,200);
  assert.match(scope.headers.get('content-type')||'',/javascript/);
  assert.match(await scope.text(),/export function examsForAssignmentClasses/);
  const geometry=await fetch(base+'/teacher-geometry-studio.js?v=cache-test');
  assert.equal(geometry.status,200);
  assert.match(geometry.headers.get('content-type')||'',/javascript/);
  assert.match(await geometry.text(),/__geoStudio/);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('unconfigured hosted service exposes a setup page without opening account APIs',async()=>{const {createSetupServer}=await import('../portal-server.mjs');const server=createSetupServer(['SUPABASE_SERVICE_ROLE_KEY']);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;try{const health=await(await fetch(base+'/api/health')).json();assert.equal(health.mode,'setup_required');assert.match(await(await fetch(base)).text(),/đang hoàn tất kết nối dữ liệu/);assert.equal((await fetch(base+'/api/login',{method:'POST',body:'{}'})).status,503);}finally{await new Promise(r=>server.close(r))}});

test('HTTP port is reachable while database initialization is still pending',async()=>{const {startHostedPortal}=await import('../portal-server.mjs');let release;const gate=new Promise(r=>release=r);const app=await startHostedPortal({env:{SESSION_SECRET:'s'.repeat(64),ADMIN_PASSWORD:'admin-test-123456',SUPABASE_URL:'https://testproject.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-only'},port:0,host:'127.0.0.1',initializeStore:async()=>{await gate;return memoryStore()}});const base='http://127.0.0.1:'+app.server.address().port;try{const pending=await fetch(base+'/api/health');assert.equal(pending.status,503);assert.equal((await pending.json()).mode,'initializing');assert.equal((await fetch(base+'/api/session')).status,503);release();await app.ready;const ready=await fetch(base+'/api/health');assert.equal(ready.status,200);assert.equal((await ready.json()).mode,'hosted');assert.equal((await fetch(base+'/api/session')).status,200);}finally{release();await app.close()}});

test('temporary database failure retries without closing the HTTP listener',async()=>{const {startHostedPortal}=await import('../portal-server.mjs');let tries=0;const app=await startHostedPortal({env:{SESSION_SECRET:'s'.repeat(64),ADMIN_PASSWORD:'admin-test-123456',SUPABASE_URL:'https://testproject.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-only'},port:0,host:'127.0.0.1',retryDelayMs:10,initializeStore:async()=>{if(++tries===1)throw Error('temporary database connection failure');return memoryStore()}});try{await app.ready;assert.equal(tries,2);assert.equal((await fetch('http://127.0.0.1:'+app.server.address().port+'/api/health')).status,200);}finally{await app.close()}});

test('class rankings handle ties, zero scores and ungraded students without exposing private records',async()=>{const {classRanking}=await import('../portal-server.mjs');const d=emptyState('admin-test-123456');d.classes=[{id:'c1',name:'10A',students:[{sbd:'1',name:'An',password:'private'},{sbd:'2',name:'Bình'},{sbd:'3',name:'Chi'},{sbd:'4',name:'Dung'}]},{id:'c2',name:'10B',students:[{sbd:'1',name:'Other'}]}];d.gradeBook=[{classId:'c1',sbd:'1',score:8},{classId:'c1',sbd:'1',score:10},{classId:'c1',sbd:'2',score:9},{classId:'c1',sbd:'3',score:0},{classId:'c1',sbd:'4',score:null},{classId:'c2',sbd:'1',score:1}];const b=classRanking(d,d.classes[0]);assert.deepEqual(b.rows.map(r=>[r.rank,r.average,r.count]),[[1,9,2],[1,9,1],[3,0,1],[null,null,0]]);assert(!JSON.stringify(b).includes('private'));});

test('teachers withdraw assigned work while retaining grades and server rejects new student submissions',()=>{const d=emptyState('admin-test-123456');d.classes=[{id:'c1',teacherId:'t1',students:[{sbd:'S1',name:'Student'}]},{id:'c2',students:[]}];d.learningExams=[{id:'e1',owner:'teacher',questions:[{id:'q1',type:'essay',points:10}]}];d.assignments=[{id:'a1',classId:'c1',examId:'e1',students:['S1'],snapshot:structuredClone(d.learningExams[0])},{id:'a2',classId:'c2',examId:'e1',snapshot:structuredClone(d.learningExams[0])}];d.gradeBook=[{id:'old',classId:'c1',sbd:'S1',score:8}];const teacher={role:'teacher',username:'teacher',account:{id:'t1'}};assert.throws(()=>applyChanges(structuredClone(d),teacher,{assignments:{upsert:[{...d.assignments[1],archivedAt:'now'}],remove:[]}}),/truy cập lớp/);applyChanges(d,teacher,{assignments:{upsert:[{...d.assignments[0],archivedAt:'now'}],remove:[]}});assert(d.assignments[0].archivedAt);assert.equal(d.assignments[0].closed,true);assert.equal(d.gradeBook.length,1);assert.equal(d.learningExams.length,1);applyChanges(d,teacher,{assignments:{upsert:[{...d.assignments[0],archivedAt:null,closed:false}],remove:[]}});assert(d.assignments[0].archivedAt);assert.equal(d.assignments[0].closed,true);assert.throws(()=>applyChanges(d,{role:'student',cid:'c1',sbd:'S1'},{learningSubmissions:{upsert:[{id:'s1',classId:'c1',sbd:'S1',assignmentId:'a1',details:[]}],remove:[]}}),/đã đóng/);});

test('teacher roster proposals preserve director fees and credentials while awaiting approval',async()=>{const {mergeTeacherRoster}=await import('../portal-server.mjs');const d=emptyState('admin-test-123456');const c={id:'c1',name:'10A',teacherId:'t1',students:[{sbd:'S1',name:'Old',fees:{month:{amount:123,status:'Đã đóng'}},attendanceRecords:[]},{sbd:'DIRECTOR_NEW',name:'Added by director'}]};d.classes=[c,{id:'c2',students:[]}];d._auth['student:c1:S1']=passwordHash('oldpassword');const before=d._auth['student:c1:S1'];const merged=mergeTeacherRoster(d,c,[{sbd:'S1',name:'Updated',password:'hackedpassword',fees:{month:{amount:0}}},{sbd:'S2',name:'New',password:'newpassword',fees:{month:{amount:999}}}]);assert.equal(merged.students[0].name,'Old');assert.equal(merged.students[0].fees.month.amount,123);assert.equal(d._auth['student:c1:S1'],before);assert.equal(merged.students[1].sbd,'DIRECTOR_NEW');assert.equal(merged.students.length,2);assert.equal(d._auth['student:c1:S2'],undefined);assert.equal(d.enrollmentApplications.length,2);assert(d.enrollmentApplications.some(a=>a.studentName==='New'&&a.status==='received'));const actor={role:'teacher',username:'t',account:{id:'t1'}};applyChanges(d,actor,{classes:{upsert:[{...c,name:'Unauthorized rename',teacherId:'hacked',students:merged.students}],remove:[]}});assert.equal(d.classes[0].name,'10A');assert.equal(d.classes[0].teacherId,'t1');assert.throws(()=>applyChanges(d,actor,{classes:{upsert:[{id:'c2',students:[]}],remove:[]}}),/chưa được phân công/);});

test('own profile changes require current password and cannot target another account or change role',async()=>{const {updateOwnProfile}=await import('../portal-server.mjs');const d=emptyState('admin-test-123456');d.accounts.push({id:'t1',username:'teacher',role:'teacher',name:'Old'});d._auth.teacher=passwordHash('oldpassword');d.classes=[{id:'c1',teacherId:'t1',teacher:'Old',students:[{sbd:'S1',name:'Student',fees:{x:{amount:500}}}]}];d._auth['student:c1:S1']=passwordHash('student123');const actor={role:'teacher',username:'teacher',account:d.accounts[1]};assert.throws(()=>updateOwnProfile(d,actor,{name:'New',currentPassword:'wrong'}),/không đúng/);const adminHash=d._auth.admin;updateOwnProfile(d,actor,{name:'New Teacher',currentPassword:'oldpassword',newPassword:'newpassword',username:'admin',role:'superadmin'});assert.equal(d.accounts[1].name,'New Teacher');assert.equal(d.accounts[1].role,'teacher');assert.equal(d.classes[0].teacher,'New Teacher');assert.equal(d._auth.admin,adminHash);assert.throws(()=>updateOwnProfile(d,{role:'student',cid:'c1',sbd:'S1'},{name:'New Student',currentPassword:'student123',newPassword:'student456'}),/chỉ được đổi mật khẩu/);updateOwnProfile(d,{role:'student',cid:'c1',sbd:'S1'},{name:'Student',currentPassword:'student123',newPassword:'student456'});assert.equal(d.classes[0].students[0].name,'Student');assert.equal(d.classes[0].students[0].fees.x.amount,500);});

test('teacher notifications are restricted to assigned classes and forced to student audience',()=>{const d=emptyState('admin-test-123456');d.classes=[{id:'c1',teacherId:'t1',students:[]},{id:'c2',students:[]}];const teacher={role:'teacher',username:'teacher',account:{id:'t1'}};assert.throws(()=>applyChanges(d,teacher,{notifications:{upsert:[{id:'n1',classId:'c2',target:'ALL',title:'Private'}],remove:[]}}),/thông báo lớp/);applyChanges(d,teacher,{notifications:{upsert:[{id:'n1',classId:'c1',target:'ALL',title:'Notice',content:'Content'}],remove:[]}});assert.equal(d.notifications[0].target,'STUDENTS');assert.equal(d.notifications[0].owner,'teacher');});


test('student practice answer check returns the key only after an active authorized practice attempt',async()=>{
 const store=memoryStore(),server=createPortalServer({store,env:{SESSION_SECRET:'p'.repeat(64)}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,{method='GET',data,cookie}={})=>fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 try{
  const adminLogin=await call('/api/login',{method:'POST',data:{role:'admin',username:'admin',password:'admin-test-123456'}});
  const admin=adminLogin.headers.get('set-cookie').split(';')[0];
  const created=await call('/api/state',{method:'PUT',cookie:admin,data:{changes:{
   classes:{upsert:[{id:'practice-class',name:'Practice 9A',students:[{sbd:'P1',name:'Practice Student',password:'practice123'}]}],remove:[]},
   learningExams:{upsert:[{id:'practice-exam',title:'Practice',duration:30,questions:[{id:'practice-q1',questionCode:'T9-1.1-NB-021',type:'mcq',text:'Cặp số (-1;2) là nghiệm của phương trình nào?',points:1,answer:'C',options:['2x + y = 0','x - 2y = 3','3x + y = -1','x + y = 2'],explanation:'Thay x = -1, y = 2 vào phương án A: -2 + 2 = 0.'}]}],remove:[]},
   assignments:{upsert:[{id:'practice-assignment',examId:'practice-exam',classId:'practice-class',audience:'class',practiceSetId:'practice-set-1'}],remove:[]}
  }}});
  assert.equal(created.status,200);
  const studentLogin=await call('/api/login',{method:'POST',data:{role:'student',className:'Practice 9A',sbd:'P1',password:'practice123'}});
  const student=studentLogin.headers.get('set-cookie').split(';')[0],view=await studentLogin.json();
  assert.equal(view.view.assignments[0].snapshot.questions[0].answer,undefined);
  assert.equal(view.view.assignments[0].snapshot.questions[0].explanation,undefined);
  const attemptSave=await call('/api/state',{method:'PUT',cookie:student,data:{changes:{learningAttempts:{upsert:[{id:'practice-attempt-1',assignmentId:'practice-assignment',classId:'practice-class',sbd:'P1',startedAt:Date.now(),answers:{}}],remove:[]}}}});
  assert.equal(attemptSave.status,200);
  const check=await call('/api/practice/check',{method:'POST',cookie:student,data:{assignmentId:'practice-assignment',attemptId:'practice-attempt-1',questionId:'practice-q1',answer:'A'}});
  assert.equal(check.status,200);
  const result=await check.json();
  assert.equal(result.correct,true);
  assert.equal(result.points,1);
  assert.match(result.correctAnswer,/^A\./);assert.match(result.correctAnswer,/C\./);
  assert.match(result.explanation,/Thay x/);assert.match(result.explanation,/2 đáp án đúng/);
  const alsoCorrect=await call('/api/practice/check',{method:'POST',cookie:student,data:{assignmentId:'practice-assignment',attemptId:'practice-attempt-1',questionId:'practice-q1',answer:'C'}});assert.equal((await alsoCorrect.json()).correct,true);
  const wrong=await call('/api/practice/check',{method:'POST',cookie:student,data:{assignmentId:'practice-assignment',attemptId:'practice-attempt-1',questionId:'practice-q1',answer:'B'}});
  assert.equal((await wrong.json()).correct,false);
  const denied=await call('/api/practice/check',{method:'POST',cookie:admin,data:{assignmentId:'practice-assignment',attemptId:'practice-attempt-1',questionId:'practice-q1',answer:'A'}});
  assert.equal(denied.status,403);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('public health endpoint does not expose tuition recovery or class billing details',async()=>{
 const store=memoryStore();
 await store.mutate(state=>{
  state.classes=[{id:'private-class',name:'11A2',students:[{sbd:'S1',name:'Private student',fees:{'Tháng 11/2026':{amount:400000,status:'Chưa đóng',calculation:{sessions:10,rate:40000}}}}]}];
  state._tuitionRecoveryMigrations={november2026ClosedCycleV4:{restoredAt:'2026-12-06T00:00:00.000Z',classes:[{className:'11A2',recalculatedStudents:25}]}};
  return state;
 });
 const server=createPortalServer({store,env:{SESSION_SECRET:'h'.repeat(64),RENDER_GIT_COMMIT:'health-test'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health');
  assert.equal(response.status,200);
  const health=await response.json();
  assert.deepEqual(health,{ok:true,mode:'hosted',version:'health-test'});
  assert(!JSON.stringify(health).includes('11A2'));
  assert(!JSON.stringify(health).includes('Private student'));
  assert.equal(health.tuitionRecovery,undefined);
  assert.equal(health.billingAudit,undefined);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
