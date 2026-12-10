import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('portal leave-date API does not require the VPS archive module to have a newer named export', async()=>{
 const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
 assert.match(server,/import \{[^}]*archiveCenterStudent,restoreCenterStudent,publicArchive[^}]*\} from '\.\/student-archive\.mjs';/);
 assert.doesNotMatch(server,/import \{[^}]*updateArchivedStudentLeaveDate[^}]*\} from '\.\/student-archive\.mjs';/);
 assert.match(server,/function updateArchivedStudentLeaveDateCompat\(d,actor/);
 assert.match(server,/updateArchivedStudentLeaveDateCompat\(current,actor,input\)/);
 assert.match(server,/Ngày nghỉ không thể trước ngày nhập học/);
});

test('offline archive leave-date editor does not dynamically import an unshipped archive export', async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const start=html.indexOf('async function changeArchivedLeaveDate');
 const end=html.indexOf('function viewArchivedStudent',start);
 assert.ok(start>=0&&end>start);
 const handler=html.slice(start,end);
 assert.match(handler,/a\.leaveEffectiveDate=leaveDate/);
 assert.match(handler,/a\.statusHistory/);
 assert.doesNotMatch(handler,/import\('\/student-archive\.mjs'\)/);
});
