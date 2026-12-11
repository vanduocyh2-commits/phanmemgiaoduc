import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBackupManifest,validateFullBackup,isValidBackupFileId,FULL_BACKUP_FORMAT,FULL_BACKUP_VERSION} from '../backup-integrity.mjs';

const required=['classes','accounts','timetable','notifications','gradeBook','learningExams','questionBank','assignments','learningSubmissions','learningAttempts','lessonPlans','learningReports','centerLessons','lessonProgress','teacherExams','teacherSubmissions','enrollmentApplications','classTransferRequests'];
const state=()=>Object.fromEntries(required.map(key=>[key,[]]));
const file=(id='file_12345',data=Buffer.from('file bytes'))=>({id,name:'de-thi.pdf',type:'application/pdf',kind:'exam',owner:'admin',data:data.toString('base64')});
const make=(d,files,createdAt='2026-12-10T20:00:00.000Z')=>{const b={format:FULL_BACKUP_FORMAT,version:FULL_BACKUP_VERSION,scope:'FULL_DATABASE_AND_FILES',createdAt,state:d,files};b.manifest=buildBackupManifest(d,files,createdAt);return b;};

test('accepts existing safe backup file ID formats and rejects path characters',()=>{
 assert.equal(isValidBackupFileId('file_12345'),true);
 assert.equal(isValidBackupFileId('essayfile_abc-123'),true);
 assert.equal(isValidBackupFileId('vault_abc_123'),true);
 assert.equal(isValidBackupFileId('abc-123_xyz'),true);
 assert.equal(isValidBackupFileId('../secret'),false);
 assert.equal(isValidBackupFileId('folder/name'),false);
 assert.equal(isValidBackupFileId(''),false);
});

test('accepts a complete backup and verifies every file checksum',()=>{
 const d=state();d.assignments=[{snapshot:{attachment:{fileId:'file_12345',name:'de-thi.pdf',kind:'exam'}}}];
 const b=make(d,[file()]);
 const result=validateFullBackup(b);
 assert.equal(result.files.count,1);
 assert.equal(result.references.missingRequired.length,0);
});

test('rejects a backup when a referenced exam file is absent',()=>{
 const d=state();d.assignments=[{snapshot:{attachment:{fileId:'missing_exam',name:'de-thi.pdf',kind:'exam'}}}];
 const b=make(d,[]);
 assert.throws(()=>validateFullBackup(b),/chưa được đóng gói/);
});

test('rejects changed file bytes even if the file ID is unchanged',()=>{
 const d=state();d.assignments=[{snapshot:{attachment:{fileId:'file_12345',name:'de-thi.pdf',kind:'exam'}}}];
 const b=make(d,[file()]);
 b.files[0].data=Buffer.from('changed').toString('base64');
 assert.throws(()=>validateFullBackup(b),/Checksum hoặc danh sách tệp/);
});

test('records old essay uploads as expired under the existing seven-day retention policy',()=>{
 const d=state();d.learningAttempts=[{files:{q1:[{id:'essayfile_old',name:'anh-bai-lam.jpg',type:'image/jpeg',createdAt:'2026-10-01T00:00:00.000Z'}]}}];
 const b=make(d,[]);
 const result=validateFullBackup(b);
 assert.equal(result.references.expiredByRetention.length,1);
 assert.equal(result.references.missingRequired.length,0);
});

test('uses the parent exam attempt timestamp when an essay attachment has no own timestamp',()=>{
 const d=state();d.learningAttempts=[{startedAt:Date.parse('2026-11-01T00:00:00.000Z'),files:{q1:[{id:'essayfile_parent_date',name:'anh-bai-lam.jpg',type:'image/jpeg'}]}}];
 const b=make(d,[]);
 const result=validateFullBackup(b);
 assert.equal(result.references.expiredByRetention.length,1);
 assert.equal(result.references.missingRequired.length,0);
});

test('rejects a missing recent essay upload rather than silently omitting it',()=>{
 const d=state();d.learningAttempts=[{files:{q1:[{id:'essayfile_recent',name:'anh-bai-lam.jpg',type:'image/jpeg',createdAt:'2026-12-09T00:00:00.000Z'}]}}];
 const b=make(d,[]);
 assert.throws(()=>validateFullBackup(b),/chưa được đóng gói/);
});

test('rejects missing required data groups',()=>{
 const d=state();delete d.questionBank;
 const b=make(d,[]);
 assert.throws(()=>validateFullBackup(b),/questionBank/);
});
