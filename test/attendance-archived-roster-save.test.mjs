import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,saveClassAttendance} from '../portal-server.mjs';
import {attendanceHistory} from '../attendance-history.mjs';

const admin={role:'admin',username:'admin',account:{role:'superadmin'}};

function fixture(leaveDate='2026-12-12'){
 const d=emptyState('admin-test-123456');
 d.classes=[{id:'c1',name:'9A4',students:[{sbd:'K9A443',name:'Học sinh đang học',fees:{},attendanceRecords:[]}]}];
 d.archivedStudents=[{
  id:'archived_K9A442',classId:'c1',leaveEffectiveDate:leaveDate,
  archivedAt:'2026-12-11T08:00:00.000Z',
  statusHistory:[{status:'inactive',effectiveDate:leaveDate,recordedAt:'2026-12-11T08:00:00.000Z'}],
  student:{sbd:'K9A442',name:'Bùi Hoàng Long',enrolledAt:'2026-12-07',fees:{},attendanceRecords:[]}
 }];
 return d;
}

test('attendance can be saved for a pupil archived after the selected class date',()=>{
 const d=fixture('2026-12-12');
 saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-11',session:'1',marks:[
  {sbd:'K9A442',status:'Có mặt'},
  {sbd:'K9A443',status:'Có mặt'}
 ]});
 const archived=d.archivedStudents[0].student;
 assert.equal(archived.attendanceRecords.length,1);
 assert.equal(archived.attendanceRecords[0].date,'2026-12-11');
 assert.equal(archived.attendanceRecords[0].status,'Có mặt');
 assert.equal(d.classes[0].students[0].attendanceRecords.length,1);
 const history=attendanceHistory(d,admin,['c1'],{classId:'c1'});
 assert.equal(history.sessions[0].total,2);
 assert.equal(history.sessions[0].marked,2);
 assert.equal(history.sessions[0].present,2);
});

test('attendance cannot be saved for an archived pupil on or after their effective leave date',()=>{
 const d=fixture('2026-12-10');
 const before=structuredClone(d);
 assert.throws(()=>saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-11',session:'1',marks:[
  {sbd:'K9A442',status:'Có mặt'}
 ]}),/Học sinh hoặc trạng thái điểm danh không hợp lệ/);
 assert.deepEqual(d,before);
});

test('attendance cannot be saved for an archived pupil before their enrollment date',()=>{
 const d=fixture('2026-12-12');
 d.archivedStudents[0].student.enrolledAt='2026-12-12';
 const before=structuredClone(d);
 assert.throws(()=>saveClassAttendance(d,admin,{classId:'c1',date:'2026-12-11',session:'1',marks:[
  {sbd:'K9A442',status:'Có mặt'}
 ]}),/Học sinh hoặc trạng thái điểm danh không hợp lệ/);
 assert.deepEqual(d,before);
});
