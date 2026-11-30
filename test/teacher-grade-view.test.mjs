import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
function sourceBetween(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.notEqual(a,-1,'Missing source marker: '+start);
 assert.notEqual(b,-1,'Missing end marker: '+end);
 return html.slice(a,b);
}
const filters=sourceBetween('function teacherGradeAssignmentsForView(selectedClass){','function grade(){');
const tableRenderer=sourceBetween('function teacherGradeTableHTML(c){','function prepareGradeExcelDownload(c){');

function harness({assignments=[],submissions=[],matrix=[]}={}){
 const sandbox={
  gradingFilter:'',
  teacherAssignments:()=>assignments,
  teacherSubmissions:()=>submissions,
  buildGradeWideTemplate:()=>{const value=[['BangDiem',matrix]];value.columnKeys=['manual:kiem tra 1|02/10/2026'];return value;},
  esc:value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),
 };
 vm.createContext(sandbox);
 vm.runInContext(filters+'\n'+tableRenderer+'\nthis.api={teacherGradeAssignmentsForView,teacherGradeSubmissionsForView,teacherGradeTableHTML,setFilter(v){gradingFilter=v;}};',sandbox);
 return sandbox;
}

test('class assignment selector includes all active class assignments across months',()=>{
 const oldAssignment={id:'old',classId:'c1',createdAt:'2026-10-05T08:00:00Z'};
 const newAssignment={id:'new',classId:'c1',createdAt:'2026-12-01T08:00:00Z'};
 const otherClass={id:'other',classId:'c2',createdAt:'2026-12-01T08:00:00Z'};
 const h=harness({assignments:[oldAssignment,newAssignment,otherClass]});
 const rows=h.api.teacherGradeAssignmentsForView({id:'c1'});
 assert.deepEqual(rows.map(x=>x.id),['old','new']);
});

test('submission list includes historical attempts for the selected class and keeps assignment filtering',()=>{
 const submissions=[
  {id:'s-old',classId:'c1',assignmentId:'old',submittedAt:'2026-10-05T09:00:00Z'},
  {id:'s-new',classId:'c1',assignmentId:'new',submittedAt:'2026-12-01T09:00:00Z'},
  {id:'s-other',classId:'c2',assignmentId:'old',submittedAt:'2026-12-01T09:00:00Z'}
 ];
 const h=harness({submissions});
 assert.deepEqual(h.api.teacherGradeSubmissionsForView({id:'c1'}).map(x=>x.id),['s-old','s-new']);
 h.api.setFilter('old');
 assert.deepEqual(h.api.teacherGradeSubmissionsForView({id:'c1'}).map(x=>x.id),['s-old']);
});

test('on-screen grade table uses the same wide roster matrix: one student per row and one assessment per column',()=>{
 const matrix=[
  ['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1','Bài mới 2'],
  ['Ngày','','','02/10/2026','',''],
  [1,'S01','An',8,'',''],
  [2,'S02','Bình',6.5,'','']
 ];
 const h=harness({matrix});
 const htmlTable=h.api.teacherGradeTableHTML({id:'c1'});
 assert.match(htmlTable,/<div>Kiểm tra 1<\/div><button[^>]*>Xóa cột ×<\/button>/);
 assert.match(htmlTable,/<th[^>]*>02\/10\/2026<\/th>/);
 assert.match(htmlTable,/<td[^>]*>An<\/td>/);
 assert.match(htmlTable,/<td[^>]*>8<\/td>/);
 assert.match(htmlTable,/<td[^>]*>Bình<\/td>/);
 assert.match(htmlTable,/<td[^>]*>6\.5<\/td>/);
 assert.match(htmlTable,/Bài mới 1/);
 assert.match(htmlTable,/Bài mới 2/);
});

test('on-screen grade table safely escapes student names and assessment titles',()=>{
 const matrix=[
  ['STT','SBD','Họ tên','<script>alert(1)</script>','Bài mới 1','Bài mới 2'],
  ['Ngày','','','02/10/2026','',''],
  [1,'S01','An <b>','<&>','','']
 ];
 const h=harness({matrix});
 const htmlTable=h.api.teacherGradeTableHTML({id:'c1'});
 assert.match(htmlTable,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.match(htmlTable,/An &lt;b&gt;/);
 assert.doesNotMatch(htmlTable,/<script>/);
});
