import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,saveClassAttendance} from '../portal-server.mjs';

const teacher={role:'teacher',username:'teacher1',account:{id:'t1'}};
function state(enrolledAt){
 const d=emptyState('teacher-test-123456');
 d.accounts=[{id:'t1',username:'teacher1',role:'teacher'}];
 d.classes=[{id:'c1',name:'9A4',teacher:'teacher1',teacherId:'t1',students:[
  {sbd:'K9A442',name:'Bùi Hoàng Long',enrolledAt,fees:{},attendanceRecords:[]}
 ]}];
 return d;
}
test('attendance save rejects a pupil before the edited admission date',()=>{
 const d=state('2026-12-07');
 assert.throws(()=>saveClassAttendance(d,teacher,{classId:'c1',date:'2026-12-03',session:'1',marks:[{sbd:'K9A442',status:'Có mặt'}]}),/Học sinh hoặc trạng thái điểm danh không hợp lệ/);
 assert.equal(d.classes[0].students[0].attendanceRecords.length,0);
});
test('attendance save accepts the pupil on or after the edited admission date',()=>{
 const d=state('2026-12-07');
 saveClassAttendance(d,teacher,{classId:'c1',date:'2026-12-07',session:'1',marks:[{sbd:'K9A442',status:'Có mặt'}]});
 assert.equal(d.classes[0].students[0].attendanceRecords[0].date,'2026-12-07');
});
