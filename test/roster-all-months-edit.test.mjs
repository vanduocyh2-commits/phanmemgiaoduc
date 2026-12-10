import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('admin roster does not lock current student profile edits on non-current months', async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const start=html.indexOf('function renderAdminStudentsTable()');
 const end=html.indexOf('const selectedFeeStudents=',start);
 assert.ok(start>=0&&end>start);
 const renderer=html.slice(start,end);
 assert.match(renderer,/window\.app\.editStudent\(/);
 assert.doesNotMatch(renderer,/historical\|\|_historical\?'<span class="ts-help">Xem lịch sử · chỉ đọc/);
});

test('historical archived roster rows expose a profile editor in admin and teacher portals', async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/_archiveId:latest\.id/);
 assert.match(html,/editArchivedStudentProfile\('\$\{esc\(_archiveId\)\}'\)/);
 assert.match(html,/editArchivedStudentProfile\(archiveId\)/);
 assert.match(html,/\/api\/students\/archive\/profile/);
});

test('archived profile editor only updates profile fields and keeps financial and attendance history separate', async()=>{
 const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
 const start=server.indexOf('function updateArchivedStudentProfileCompat');
 const end=server.indexOf('export function findStudentDuplicates',start);
 assert.ok(start>=0&&end>start);
 const helper=server.slice(start,end);
 assert.match(helper,/const allowed=\['name','dob','address','parentName','parentPhone','school','schoolClass','gender','studentPhone','email'\]/);
 assert.match(helper,/Object\.assign\(a\.student,changes\)/);
 assert.doesNotMatch(helper,/attendanceRecords|fees|attendance\s*=/);
 assert.ok(server.includes("p==='/api/students/archive/profile'"));
});
