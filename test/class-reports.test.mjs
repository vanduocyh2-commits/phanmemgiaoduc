import {test} from 'node:test';import assert from 'node:assert/strict';import {inflateRawSync} from 'node:zlib';
import {buildClassReport,buildFamilyPortalReport,buildTuitionDetailReport} from '../class-reports.mjs';import {emptyState} from '../portal-server.mjs';import {setTuition} from '../tuition.mjs';import {archiveCenterStudent,restoreCenterStudent} from '../student-archive.mjs';
function unzip(b){const files={};let i=0;while(b.readUInt32LE(i)===0x04034b50){const method=b.readUInt16LE(i+8),len=b.readUInt32LE(i+18),nl=b.readUInt16LE(i+26),el=b.readUInt16LE(i+28),name=b.subarray(i+30,i+30+nl).toString(),start=i+30+nl+el,data=b.subarray(start,start+len);files[name]=(method===8?inflateRawSync(data):data).toString();i=start+len;}return files;}
function fixture(){const d=emptyState('admin-test-123456');d.classes=[{id:'c1',name:'8A',teacherId:'t1',students:[{sbd:'0001',name:'=An',attendanceRecords:[{date:'2026-10-01',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'}],fees:{}}]},{id:'c2',name:'8B',teacherId:'t2',students:[{sbd:'0002',name:'Other',fees:{}}]}];d.assignments=[{id:'a1',classId:'c1',createdBy:'teacher',createdAt:'2026-10-01T01:00:00Z',snapshot:{title:'Bài kiểm tra',questions:[]}}];d.learningSubmissions=[{id:'s1',classId:'c1',sbd:'0001',assignmentId:'a1',score:3,status:'graded',details:[]},{id:'s2',classId:'c1',sbd:'0001',assignmentId:'a1',score:8,status:'graded',details:[]},{id:'s3',classId:'c1',sbd:'0001',assignmentId:'a1',score:10,status:'pending',details:[]}];d.gradeBook=[{id:'g1',classId:'c1',sbd:'0001',title:'Miệng',date:'2026-10-02',score:0}];return d;}
test('class Excel titles, filenames, numeric highest scores and average including zero; pending excluded',()=>{const d=fixture(),before=structuredClone(d),r=buildClassReport(d,{role:'admin'},{kind:'grades',classIds:['c1']}),f=unzip(r.bytes),x=f['xl/worksheets/sheet1.xml'];assert.equal(r.filename,'BANG_DIEM_LOP_8A.xlsx');assert.match(x,/BẢNG ĐIỂM - LỚP 8A/);assert.match(x,/<c r="B6"[^>]*t="inlineStr"><is><t[^>]*>0001</);assert.match(x,/<c r="D6"[^>]*><v>8<\/v>/);assert.match(x,/<c r="E6"[^>]*><v>0<\/v>/);assert.match(x,/<c r="F6"[^>]*><v>4<\/v>/);assert.match(x,/<mergeCell ref="A1:F1"/);assert.match(x,/orientation="landscape"/);assert.match(x,/topLeftCell="D6"/);assert(!x.includes('Other'));assert.deepEqual(d,before);assert.match(f['xl/workbook.xml'],/BÀI NỘP 8A/);});
test('fees export has uppercase class/month titles, summary, details and numeric money per class',()=>{const d=fixture();setTuition(d.classes[0].students[0],'Tháng 10/2026',{rate:100000,photo:20000});const r=buildClassReport(d,{role:'admin'},{kind:'fees',classIds:['c1','c2'],month:'Tháng 10/2026'}),f=unzip(r.bytes);assert.equal(r.filename,'BANG_HOC_PHI_CAC_LOP_8A_8B_THANG_10_2026.xlsx');assert.match(f['xl/worksheets/sheet1.xml'],/BẢNG HỌC PHÍ - LỚP 8A/);assert.match(f['xl/worksheets/sheet1.xml'],/THÁNG 10\/2026/);assert.match(f['xl/worksheets/sheet1.xml'],/<c r="E6"[^>]*><v>120000<\/v>/);assert.match(f['xl/worksheets/sheet3.xml'],/BẢNG HỌC PHÍ - LỚP 8B/);assert.match(f['xl/styles.xml'],/Times New Roman/);});
test('report permission checks protect fees and unrelated grades; assignment author sees own foreign assignment only',()=>{const d=fixture(),m={role:'teacher',username:'teacher',account:{id:'t1'}};assert.throws(()=>buildClassReport(d,m,{kind:'fees',classIds:['c1'],month:'Tháng 10/2026'}),/quyền/);assert.throws(()=>buildClassReport(d,m,{kind:'grades',classIds:['c2']}),/quyền/);d.assignments[0].classId='c2';const r=buildClassReport(d,m,{kind:'grades',classIds:['c2']});assert(!unzip(r.bytes)['xl/worksheets/sheet1.xml'].includes('MIỆNG'));assert.throws(()=>buildClassReport(d,{role:'student'},{kind:'grades',classIds:['c1']}),/quyền/);});

test('grades export supports highest, latest and a specific graded attempt without counting pending submissions',()=>{const d=fixture();d.learningSubmissions.push({id:'s4',classId:'c1',sbd:'0001',assignmentId:'a1',score:6,status:'graded',attemptNo:3,submittedAt:'2026-10-03T10:00:00Z',details:[]});d.learningSubmissions[1].attemptNo=2;d.learningSubmissions[1].submittedAt='2026-10-02T10:00:00Z';d.learningSubmissions[0].attemptNo=1;d.learningSubmissions[0].submittedAt='2026-10-01T10:00:00Z';const get=opts=>unzip(buildClassReport(d,{role:'admin'},{kind:'grades',classIds:['c1'],...opts}).bytes)['xl/worksheets/sheet1.xml'];assert.match(get({attemptMode:'highest'}),/<c r="D6"[^>]*><v>8<\/v>/);assert.match(get({attemptMode:'latest'}),/<c r="D6"[^>]*><v>6<\/v>/);assert.match(get({attemptMode:'specific',attemptNo:2}),/<c r="D6"[^>]*><v>8<\/v>/);assert.match(get({attemptMode:'specific',attemptNo:1}),/<c r="D6"[^>]*><v>3<\/v>/);assert.match(get({attemptMode:'specific',attemptNo:4}),/<c r="D6"[^>]*t="inlineStr"/);assert.throws(()=>buildClassReport(d,{role:'admin'},{kind:'grades',classIds:['c1'],attemptMode:'specific',attemptNo:0}),/Lượt làm/);});

test('family portal Excel export is scoped to the signed-in student and includes attendance plus published tuition',()=>{
 const d=fixture(),student=d.classes[0].students[0];student.fees={'Tháng 10/2026':{amount:120000,paidAmount:40000,status:'Chưa đóng',paymentDate:'2026-10-05'}};
 student.attendanceRecords.push({date:'2026-10-08',session:'2',status:'Muộn',recordedRole:'teacher',billingMonth:'Tháng 10/2026'});
 d.classes[0].students.push({sbd:'0009',name:'Secret student',fees:{},attendanceRecords:[]});
 const scoped={...d,classes:[{...d.classes[0],students:[student]}]};
 const report=buildFamilyPortalReport(scoped,{role:'parent',cid:'c1',sbd:'0001'},{period:'month:2026-10'}),files=unzip(report.bytes);
 assert.equal(report.filename,'BAO_CAO_HOC_TAP_HOC_PHI_0001.xlsx');
 assert.match(files['xl/workbook.xml'],/ĐIỂM DANH/);assert.match(files['xl/workbook.xml'],/HỌC PHÍ/);
 assert.match(files['xl/worksheets/sheet2.xml'],/2026-10-08/);
 assert.match(files['xl/worksheets/sheet3.xml'],/Tháng 10\/2026/);
 assert(!Object.values(files).some(x=>x.includes('Secret student')));
 assert.throws(()=>buildFamilyPortalReport(scoped,{role:'parent',cid:'c1',sbd:'0009'},{period:'all'}),/Không tìm thấy hồ sơ/);
 assert.throws(()=>buildFamilyPortalReport(scoped,{role:'teacher',cid:'c1',sbd:'0001'},{period:'all'}),/Chỉ học sinh hoặc phụ huynh/);
});

test('detailed tuition export preserves actual receipts and displays paid, partial, unpaid and no-fee statuses',()=>{
 const d=fixture(),students=d.classes[0].students;
 students[0].fees={'Tháng 10/2026':{amount:300000,paidAmount:100000,status:'Chưa đóng',calculation:{sessions:7,rate:40000,photo:10000,netTuition:280000,photoCharge:10000,arrears:10000}}};
 students.push({sbd:'0002',name:'Paid student',attendanceRecords:[],fees:{'Tháng 10/2026':{amount:290000,paidAmount:290000,status:'Đã đóng'}}});
 students.push({sbd:'0003',name:'No fee student',attendanceRecords:[],fees:{'Tháng 10/2026':{amount:0,paidAmount:0,status:'Đã đóng'}}});
 const report=buildTuitionDetailReport(d,{role:'admin'},{classIds:['c1'],month:'Tháng 10/2026'}),sheet=unzip(report.bytes)['xl/worksheets/sheet1.xml'];
 assert.match(sheet,/ĐÃ NỘP/);assert.match(sheet,/CÒN THIẾU/);assert.match(sheet,/TRẠNG THÁI NỘP/);
 assert.ok(sheet.includes('>Đã nộp một phần</t>'));
 assert.ok(sheet.includes('>Đã nộp đủ</t>'));
 assert.ok(sheet.includes('>Không phát sinh học phí</t>'));
 assert.match(sheet,/<c r="L6"[^>]*><v>100000/);assert.match(sheet,/<c r="M6"[^>]*><v>200000/);
 assert.match(sheet,/<c r="L9"[^>]*><v>390000/);assert.match(sheet,/<c r="M9"[^>]*><v>200000/);
});

test('monthly tuition reports retain students who left during that month and exclude inactive later months',()=>{
 const d=fixture(),student=d.classes[0].students[0];
 student.fees={'Tháng 11/2026':{amount:160000,paidAmount:40000,status:'Chưa đóng',calculation:{sessions:4,rate:40000,netTuition:160000}}};
 student.attendanceRecords.push({date:'2026-11-04',status:'Có mặt',billingMonth:'Tháng 11/2026'});
 archiveCenterStudent(d,{role:'admin',username:'admin'},{classId:'c1',sbd:'0001',leaveDate:'2026-11-12'});
 const november=unzip(buildClassReport(d,{role:'admin'},{kind:'fees',classIds:['c1'],month:'Tháng 11/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 const december=unzip(buildClassReport(d,{role:'admin'},{kind:'fees',classIds:['c1'],month:'Tháng 12/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 assert.match(november,/0001/);assert.match(november, /=An/);assert(!december.includes('0001'));
 const detail=unzip(buildTuitionDetailReport(d,{role:'admin'},{classIds:['c1'],month:'Tháng 11/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 assert.match(detail,/0001/);assert.match(detail,/Đã nộp một phần/);
 restoreCenterStudent(d,{role:'admin',username:'admin'},{archiveId:d.archivedStudents[0].id,restoreDate:'2026-12-03'});
 const restoredDecember=unzip(buildTuitionDetailReport(d,{role:'admin'},{classIds:['c1'],month:'Tháng 12/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 assert.match(restoredDecember,/0001/);
});

test('a restored pupil is excluded from months when the pupil was on leave',()=>{
 const d=fixture(),student=d.classes[0].students[0];
 student.fees={'Tháng 11/2026':{amount:0,paidAmount:0,status:'Chưa đóng'}};
 archiveCenterStudent(d,{role:'admin',username:'admin'},{classId:'c1',sbd:'0001',leaveDate:'2026-10-20'});
 const archive=d.archivedStudents[0];
 restoreCenterStudent(d,{role:'admin',username:'admin'},{archiveId:archive.id,restoreDate:'2026-12-03'});
 const november=unzip(buildClassReport(d,{role:'admin'},{kind:'fees',classIds:['c1'],month:'Tháng 11/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 const december=unzip(buildClassReport(d,{role:'admin'},{kind:'fees',classIds:['c1'],month:'Tháng 12/2026'}).bytes)['xl/worksheets/sheet1.xml'];
 assert(!november.includes('0001'));assert.match(december,/0001/);
});
