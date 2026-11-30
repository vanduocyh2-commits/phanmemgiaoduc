import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
function between(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.notEqual(a,-1,'Missing source marker: '+start);
 assert.notEqual(b,-1,'Missing end marker: '+end);
 return html.slice(a,b);
}
const dateHelper=between('function gradeExcelDate(value){','function gradeImportKey(g){');
const builder=between('function buildGradeWideTemplate(c){','function teacherGradeTableHTML(c){');

function build({students,assignments,submissions,grades}){
 const sandbox={
  state:{assignments,learningSubmissions:submissions,gradeBook:grades},
  XLSX:{SSF:{parse_date_code:()=>null}},
  gradeExcelDate(value){
   if(value===null||value===undefined||value==='')return '';
   const t=String(value).trim();
   let m=t.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
   if(m)return String(Number(m[1])).padStart(2,'0')+'/'+String(Number(m[2])).padStart(2,'0')+'/'+m[3];
   m=t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
   if(m)return String(Number(m[3])).padStart(2,'0')+'/'+String(Number(m[2])).padStart(2,'0')+'/'+m[1];
   return '';
  }
 };
 vm.createContext(sandbox);
 vm.runInContext(builder+'\nthis.buildGradeWideTemplate=buildGradeWideTemplate;',sandbox);
 return sandbox.buildGradeWideTemplate({id:'c1',name:'9A3',students})[0][1];
}

test('includes the highest graded online attempt for each student and assignment',()=>{
 const rows=build({
  students:[{sbd:'S01',name:'An'},{sbd:'S02',name:'Bình'}],
  assignments:[{id:'a1',classId:'c1',snapshot:{title:'Kiểm tra chương 1'},createdAt:'2026-11-28T09:00:00Z'}],
  submissions:[
   {id:'sub1',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:6.5,submittedAt:'2026-11-28T10:00:00Z'},
   {id:'sub2',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:8.5,submittedAt:'2026-11-29T10:00:00Z'},
   {id:'sub3',classId:'c1',assignmentId:'a1',sbd:'S02',status:'pending',score:9,submittedAt:'2026-11-29T10:00:00Z'}
  ],
  grades:[]
 });
 assert.equal(rows[0][3],'Kiểm tra chương 1');
 assert.equal(rows[1][3],'28/11/2026');
 assert.equal(rows[2][3],8.5);
 assert.equal(rows[3][3],'');
});

test('keeps distinct assigned assessments separate even when title and date match',()=>{
 const rows=build({
  students:[{sbd:'S01',name:'An'}],
  assignments:[
   {id:'a1',classId:'c1',snapshot:{title:'Bài kiểm tra'},createdAt:'2026-11-28T09:00:00Z'},
   {id:'a2',classId:'c1',snapshot:{title:'Bài kiểm tra'},createdAt:'2026-11-28T11:00:00Z'}
  ],
  submissions:[
   {id:'sub1',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:4,submittedAt:'2026-11-28T10:00:00Z'},
   {id:'sub2',classId:'c1',assignmentId:'a2',sbd:'S01',status:'graded',score:9,submittedAt:'2026-11-28T12:00:00Z'}
  ],
  grades:[]
 });
 assert.equal(rows[0][3],'Bài kiểm tra');
 assert.equal(rows[0][4],'Bài kiểm tra');
 assert.equal(rows[2][3],4);
 assert.equal(rows[2][4],9);
});

test('keeps manual grades and excludes other classes, archived assignments, and ungraded submissions',()=>{
 const rows=build({
  students:[{sbd:'S01',name:'An'}],
  assignments:[
   {id:'a1',classId:'c1',snapshot:{title:'Bài trực tuyến'},createdAt:'2026-11-28T09:00:00Z'},
   {id:'a2',classId:'c2',snapshot:{title:'Lớp khác'},createdAt:'2026-11-28T09:00:00Z'},
   {id:'a3',classId:'c1',archivedAt:'2026-11-28',snapshot:{title:'Đã lưu trữ'},createdAt:'2026-11-28T09:00:00Z'}
  ],
  submissions:[
   {id:'sub1',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:7,submittedAt:'2026-11-28T10:00:00Z'},
   {id:'sub2',classId:'c2',assignmentId:'a2',sbd:'S01',status:'graded',score:10,submittedAt:'2026-11-28T10:00:00Z'},
   {id:'sub3',classId:'c1',assignmentId:'a3',sbd:'S01',status:'graded',score:10,submittedAt:'2026-11-28T10:00:00Z'},
   {id:'sub4',classId:'c1',assignmentId:'a1',sbd:'S01',status:'pending',score:10,submittedAt:'2026-11-28T10:00:00Z'}
  ],
  grades:[{id:'g1',classId:'c1',sbd:'S01',title:'Kiểm tra miệng',date:'01/11/2026',score:8}]
 });
 const manualCol=rows[0].indexOf('Kiểm tra miệng'),onlineCol=rows[0].indexOf('Bài trực tuyến');
 assert.ok(manualCol>2&&onlineCol>2);
 assert.equal(rows[2][manualCol],8);
 assert.equal(rows[2][onlineCol],7);
 assert.equal(rows[0].length,7);
});

test('uses an explicit manual assignment grade when present and does not duplicate it with online attempts',()=>{
 const rows=build({
  students:[{sbd:'S01',name:'An'}],
  assignments:[{id:'a1',classId:'c1',snapshot:{title:'Bài giao'},createdAt:'2026-11-28T09:00:00Z'}],
  submissions:[{id:'sub1',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:7,submittedAt:'2026-11-28T10:00:00Z'}],
  grades:[{id:'g1',classId:'c1',sbd:'S01',assignmentId:'a1',title:'Bài giao',date:'28/11/2026',score:9}]
 });
 assert.equal(rows[0].filter(x=>x==='Bài giao').length,1);
 assert.equal(rows[2][3],9);
});
