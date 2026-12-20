import {test} from 'node:test';
import assert from 'node:assert/strict';
import {requestStudentDeletion,reviewStudentDeletion} from '../student-deletion-requests.mjs';

function fixture(){
 const student={sbd:'K8B02',name:'Bùi Tiến Minh',fees:{'2026-12':{amount:120000,paidAmount:80000}},attendanceRecords:[{date:'2026-12-01',status:'Có mặt'}]};
 return {classes:[{id:'c8b',name:'8B',teacherId:'t1',students:[student]},{id:'c9a',name:'9A',students:[{sbd:'K9A01',name:'Học sinh khác'}]}],accounts:[{id:'t1',username:'teacher1',name:'Giáo viên',role:'teacher'}],archivedStudents:[],studentDeletionRequests:[],assignments:[{classId:'c8b',students:['K8B02']}],gradeBook:[{id:'g1',classId:'c8b',sbd:'K8B02',score:8}],learningSubmissions:[],learningAttempts:[],learningReports:[],lessonProgress:[],notifications:[],admissionAccounts:[],enrollmentApplications:[],_auth:{'student:c8b:K8B02':'credential'},_revision:1};
}

test('teacher request stays pending and leaves student and all learning/tuition data untouched',()=>{
 const d=fixture(),actor={role:'teacher',username:'teacher1',account:{id:'t1',name:'Giáo viên'}};
 const request=requestStudentDeletion(d,actor,{classId:'c8b',sbd:'K8B02',reason:'Chuyển nơi ở'});
 assert.equal(request.status,'pending');
 assert.equal(d.classes[0].students.length,1);
 assert.equal(d.classes[0].students[0].fees['2026-12'].paidAmount,80000);
 assert.equal(d.classes[0].students[0].attendanceRecords.length,1);
 assert.equal(d.gradeBook.length,1);
 assert.equal(d.assignments[0].students[0],'K8B02');
 assert.equal(d._auth['student:c8b:K8B02'],'credential');
 assert.equal(requestStudentDeletion(d,actor,{classId:'c8b',sbd:'K8B02'}).id,request.id);
 assert.equal(d.studentDeletionRequests.length,1);
});

test('only admin can review; rejection keeps student active',()=>{
 const d=fixture(),teacher={role:'teacher',username:'teacher1',account:{id:'t1'}},admin={role:'admin',username:'admin'};
 const request=requestStudentDeletion(d,teacher,{classId:'c8b',sbd:'K8B02'});
 assert.throws(()=>reviewStudentDeletion(d,teacher,{requestId:request.id,decision:'approve'}),/Chỉ quản trị/);
 reviewStudentDeletion(d,admin,{requestId:request.id,decision:'reject',note:'Tiếp tục học'});
 assert.equal(d.studentDeletionRequests[0].status,'rejected');
 assert.equal(d.classes[0].students.length,1);
 assert.equal(d.archivedStudents.length,0);
});

test('admin approval removes student from active roster but preserves full history in archive',()=>{
 const d=fixture(),teacher={role:'teacher',username:'teacher1',account:{id:'t1'}},admin={role:'admin',username:'admin'};
 const request=requestStudentDeletion(d,teacher,{classId:'c8b',sbd:'K8B02'});
 reviewStudentDeletion(d,admin,{requestId:request.id,decision:'approve'});
 assert.equal(d.studentDeletionRequests[0].status,'approved');
 assert.equal(d.classes[0].students.length,0);
 assert.equal(d.classes[1].students.length,1);
 assert.equal(d.archivedStudents.length,1);
 assert.equal(d.archivedStudents[0].student.name,'Bùi Tiến Minh');
 assert.equal(d.archivedStudents[0].student.fees['2026-12'].paidAmount,80000);
 assert.equal(d.archivedStudents[0].student.attendanceRecords.length,1);
 assert.equal(d.archivedStudents[0].records.gradeBook[0].id,'g1');
 assert.equal(d.gradeBook.length,0);
 assert.equal(d._auth['student:c8b:K8B02'],undefined);
 assert.equal(d.assignments[0].students.length,0);
});
