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
const deletion=between('function deleteGradeColumn(classId,columnKey,title){','function prepareGradeExcelDownload(c){');
const builder=between('function buildGradeWideTemplate(c){','function teacherGradeTableHTML(c){');
const renderer=between('function teacherGradeTableHTML(c){','function deleteGradeColumn(classId,columnKey,title){');

function harness({confirm=true,allowed=true}={}){
 const state={
  classes:[{id:'c1',name:'9A3'}],
  assignments:[{id:'a1',classId:'c1',snapshot:{title:'Bài trùng tên'},createdAt:'2026-11-28T09:00:00Z'}],
  learningSubmissions:[{id:'sub1',classId:'c1',assignmentId:'a1',sbd:'S01',status:'graded',score:8}],
  gradeBook:[
   {id:'learning_sub1',classId:'c1',sbd:'S01',assignmentId:'a1',title:'Bài trùng tên',score:8,source:'learning'},
   {id:'g1',classId:'c1',sbd:'S01',title:'Kiểm tra miệng',date:'01/11/2026',score:7},
   {id:'g2',classId:'c1',sbd:'S02',title:'Kiểm tra miệng',date:'01/11/2026',score:6},
   {id:'g3',classId:'c1',sbd:'S01',title:'Kiểm tra miệng',date:'02/11/2026',score:9},
   {id:'g4',classId:'c2',sbd:'S01',title:'Kiểm tra miệng',date:'01/11/2026',score:5}
  ]
 };
 const messages=[];let persists=0,refreshes=0;
 const sandbox={state,canManageClass:()=>allowed,confirm:()=>confirm,persist(){persists++;},refreshUI(){refreshes++;},toast:m=>messages.push(m),gradeExcelDate(v){const m=String(v||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?String(Number(m[1])).padStart(2,'0')+'/'+String(Number(m[2])).padStart(2,'0')+'/'+m[3]:String(v||'');}};
 vm.createContext(sandbox);
 vm.runInContext(deletion+'\nthis.removeColumn=deleteGradeColumn;',sandbox);
 return {state,sandbox,messages,counts:()=>({persists,refreshes})};
}

test('deleting an online assessment column hides it from the gradebook but preserves submissions and assignment',()=>{
 const h=harness();
 h.sandbox.removeColumn('c1','assignment:a1','Bài trùng tên');
 assert.equal(h.state.gradeBookHiddenColumns.length,1);
 assert.deepEqual(h.state.gradeBookHiddenColumns[0],{classId:'c1',key:'assignment:a1',hiddenAt:h.state.gradeBookHiddenColumns[0].hiddenAt});
 assert.equal(h.state.gradeBook.some(g=>g.id==='learning_sub1'),false);
 assert.equal(h.state.learningSubmissions.length,1);
 assert.equal(h.state.assignments.length,1);
 assert.deepEqual(h.counts(),{persists:1,refreshes:1});
});

test('deleting a manual column removes all students scores only for the exact title and date',()=>{
 const h=harness();
 h.sandbox.removeColumn('c1','manual:kiểm tra miệng|01/11/2026','Kiểm tra miệng');
 assert.deepEqual(h.state.gradeBook.map(g=>g.id),['learning_sub1','g3','g4']);
 assert.deepEqual(h.counts(),{persists:1,refreshes:1});
});

test('cancelled deletion and unauthorized deletion do not mutate data',()=>{
 const cancelled=harness({confirm:false});
 cancelled.sandbox.removeColumn('c1','assignment:a1','Bài trùng tên');
 assert.equal(cancelled.state.gradeBookHiddenColumns,undefined);
 assert.deepEqual(cancelled.counts(),{persists:0,refreshes:0});
 const denied=harness({allowed:false});
 denied.sandbox.removeColumn('c1','assignment:a1','Bài trùng tên');
 assert.equal(denied.state.gradeBookHiddenColumns,undefined);
 assert.deepEqual(denied.counts(),{persists:0,refreshes:0});
});

test('grade column renderer wires the stable column key to the delete action',()=>{
 assert.match(renderer,/template\.columnKeys\s*\|\|\s*\[\]/);
 assert.match(renderer,/window\.app\.deleteGradeColumn/);
 assert.match(builder,/result\.columnKeys=columns\.map\(x=>x\.key\)/);
});
