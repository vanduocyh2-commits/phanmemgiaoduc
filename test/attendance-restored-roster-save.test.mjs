import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,saveClassAttendance} from '../portal-server.mjs';

const admin={role:'admin',username:'admin',account:{role:'superadmin'}};

function stateWithRestoredPupil(){
 const d=emptyState('admin-test-123456');
 d.classes=[{id:'c1',name:'9A4',students:[]}];
 d.archivedStudents=[{
  id:'archived_K9A442',classId:'c1',leaveEffectiveDate:'2026-12-08',
  archivedAt:'2026-12-08T08:00:00.000Z',
  restoredAt:'2026-12-10T08:00:00.000Z',
  restoreEffectiveDate:'2026-12-10',
  statusHistory:[{status:'inactive',effectiveDate:'2026-12-08',recordedAt:'2026-12-08T08:00:00.000Z'}],
  student:{sbd:'K9A442',name:'Bùi Hoàng Long',enrolledAt:'2026-12-07',fees:{},attendanceRecords:[]}
 }];
 return d;
}

test('attendance accepts restored archived pupil on a date before their effective leave',()=>{
 const d=stateWithRestoredPupil();
 saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-07',session:'1',marks:[{sbd:'K9A442',status:'Có mặt'}]});
 assert.equal(d.archivedStudents[0].student.attendanceRecords[0].date,'2026-12-07');
});

test('attendance rejects archived pupil during the inactive interval',()=>{
 const d=stateWithRestoredPupil();
 assert.throws(()=>saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-09',session:'1',marks:[{sbd:'K9A442',status:'Có mặt'}]}),/Học sinh hoặc trạng thái điểm danh không hợp lệ/);
 assert.equal(d.archivedStudents[0].student.attendanceRecords.length,0);
});

test('attendance accepts restored archived pupil from effective restore date',()=>{
 const d=stateWithRestoredPupil();
 saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-10',session:'1',marks:[{sbd:'K9A442',status:'Có mặt'}]});
 assert.equal(d.archivedStudents[0].student.attendanceRecords[0].date,'2026-12-10');
});

test('attendance can be re-saved after an administrator changes enrollment date later than an already-attended date',()=>{
 const d=emptyState('admin-test-123456');
 const pupil={sbd:'K9A442',name:'Bùi Hoàng Long',enrolledAt:'2026-12-12',fees:{},attendanceRecords:[{date:'2026-12-07',session:'1',status:'Có mặt',recordedBy:'teacher1',recordedRole:'teacher',updatedAt:'2026-12-07T10:00:00.000Z'}]};
 d.classes=[{id:'c1',name:'9A4',students:[pupil]}];
 saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-07',session:'1',marks:[{sbd:'K9A442',status:'Vắng',absenceType:'excused'}]});
 assert.equal(pupil.attendanceRecords.length,1);
 assert.equal(pupil.attendanceRecords[0].date,'2026-12-07');
 assert.equal(pupil.attendanceRecords[0].status,'Vắng');
 assert.equal(pupil.attendanceRecords[0].absenceType,'excused');
});
