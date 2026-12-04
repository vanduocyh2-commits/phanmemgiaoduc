import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centerYearPreview,applyCenterAcademicYear,academicYearStart,currentAcademicYear,nextAcademicYear} from '../center-academic-year.mjs';
function fixture(){return {_revision:4,classes:[{id:'c8',name:'Lớp 8A',students:[{sbd:'S01',name:'An',fees:{Oct:{amount:500}},attendanceRecords:[{date:'2026-10-01',status:'Có mặt'}]},{sbd:'S02',name:'Bình'}]},{id:'c9',name:'Lớp 9A',students:[]}],gradeBook:[{id:'g1',classId:'c8',sbd:'S01',score:9}],learningSubmissions:[{id:'a1',classId:'c8',sbd:'S01'}],archivedStudents:[]};}
function transferStub(state,actor,input){
 const source=state.classes.find(c=>c.id===input.classId),target=state.classes.find(c=>c.id===input.targetClassId),pupil=source.students.find(s=>s.sbd===input.sbd);
 source.students=source.students.filter(s=>s!==pupil);pupil.sbd=input.newSbd;target.students.push(pupil);
 for(const key of ['gradeBook','learningSubmissions'])for(const row of state[key]||[])if(row.classId===input.classId&&row.sbd===input.sbd){row.classId=target.id;row.sbd=input.newSbd;}
 state._revision++;return state;
}
test('preview returns center classes, students and current revision without mutation',()=>{const d=fixture(),before=structuredClone(d);const p=centerYearPreview(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2026-2027'});assert.equal(p.students.length,2);assert.equal(p.revision,4);assert.equal(p.classes[1].name,'Lớp 9A');assert.deepEqual(d,before);});
test('complete assigns fresh sequential SBDs to promoted and retained students',()=>{const d=fixture();const result=applyCenterAcademicYear(d,{role:'admin',username:'admin'},{fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'promote',targetClassId:'c9'},{classId:'c8',sbd:'S02',action:'retain'}]},{transfer:transferStub});const record=result.centerAcademicYears[0];assert.equal(record.count,2);assert.equal(record.students[0].student.fees.Oct.amount,500);assert.equal(record.students[0].related.gradeBook[0].score,9);assert.equal(record.students[0].sbd,'S01');assert.equal(record.students[0].newSbd,'K9A01');assert.equal(record.students[1].newSbd,'K8A01');assert.equal(d.classes[0].students.length,1);assert.equal(d.classes[0].students[0].sbd,'K8A01');assert.equal(d.classes[1].students[0].name,'An');assert.equal(d.classes[1].students[0].sbd,'K9A01');assert.equal(d.gradeBook[0].sbd,'K9A01');assert.equal(d._revision,7);});
test('withdrawal archives through the existing archive service without a new SBD',()=>{const d=fixture();let archived=0;const result=applyCenterAcademicYear(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'leave'}]},{archive(state,actor,input){archived++;const c=state.classes.find(x=>x.id===input.classId);c.students=c.students.filter(x=>x.sbd!==input.sbd);state._revision++;}});assert.equal(archived,1);assert.equal(result.centerAcademicYears[0].students[0].newSbd,null);assert.equal(d.classes[0].students.length,1);});
test('rejects teachers, stale revisions, repeated year and duplicate students',()=>{const d=fixture();assert.throws(()=>centerYearPreview(d,{role:'teacher'},{fromYear:'2025-2026',toYear:'2026-2027'}),/quản trị/);assert.throws(()=>applyCenterAcademicYear(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:3,actions:[]}),/thay đổi/);const input={fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'retain'},{classId:'c8',sbd:'S01',action:'retain'}]};assert.throws(()=>applyCenterAcademicYear(d,{role:'admin'},input,{transfer:transferStub}),/lặp/);applyCenterAcademicYear(d,{role:'admin'}, {...input,actions:[{classId:'c8',sbd:'S01',action:'retain'}]},{transfer:transferStub});assert.throws(()=>applyCenterAcademicYear(d,{role:'admin'},{...input,actions:[{classId:'c8',sbd:'S02',action:'retain'}]},{}),/đã được tổng kết/);});
test('validates all targets before mutating student data',()=>{const d=fixture(),before=structuredClone(d);assert.throws(()=>applyCenterAcademicYear(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'retain'},{classId:'c8',sbd:'S02',action:'promote',targetClassId:'missing'}]},{transfer:transferStub}),/Chọn lớp tiếp nhận/);assert.deepEqual(d,before);});

test('academic year is derived automatically from September through August',()=>{
 assert.equal(academicYearStart(new Date('2026-08-31T12:00:00+07:00')),2025);
 assert.equal(academicYearStart(new Date('2026-09-01T00:00:00+07:00')),2026);
 assert.equal(currentAcademicYear(new Date('2026-12-04T07:30:00+07:00')),'2026-2027');
 assert.equal(currentAcademicYear(new Date('2027-06-15T12:00:00+07:00')),'2026-2027');
 assert.equal(nextAcademicYear('2026-2027'),'2027-2028');
});
test('preview and completion require consecutive academic years',()=>{
 const d=fixture();
 assert.throws(()=>centerYearPreview(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2027-2028'}),/liên tiếp/);
 assert.throws(()=>centerYearPreview(d,{role:'admin'},{fromYear:'2026-2027',toYear:'2026-2027'}),/liên tiếp/);
 assert.throws(()=>applyCenterAcademicYear(d,{role:'admin'},{fromYear:'2025-2026',toYear:'2027-2028',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'retain'}]},{transfer:transferStub}),/liên tiếp/);
});

test('preview exposes a compact rollover history without full student profile data',()=>{
 const d=fixture();
 applyCenterAcademicYear(d,{role:'admin',username:'admin'},{fromYear:'2025-2026',toYear:'2026-2027',expectedRevision:4,actions:[{classId:'c8',sbd:'S01',action:'retain'}]},{transfer:transferStub});
 const preview=centerYearPreview(d,{role:'admin'},{fromYear:'2026-2027',toYear:'2027-2028'});
 assert.equal(preview.history.length,1);
 assert.equal(preview.history[0].fromYear,'2025-2026');
 assert.equal(preview.history[0].students[0].oldSbd,'S01');
 assert.equal(preview.history[0].students[0].newSbd,'K8A01');
 assert.equal(Object.hasOwn(preview.history[0].students[0],'student'),false);
});
