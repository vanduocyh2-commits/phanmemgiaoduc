import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
function sourceBetween(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.notEqual(a,-1,'Không tìm thấy đoạn mã: '+start);
 assert.notEqual(b,-1,'Không tìm thấy điểm kết thúc: '+end);
 return html.slice(a,b);
}
const helpers=sourceBetween('function gradeExcelDate(value){','function gradeXmlEscape(value){');
const importer=sourceBetween('function importGradeWideWorkbook(wb,c){','async function importGradeExcel(input){');
const confirmer=sourceBetween('function cancelGradeExcelImport(){','function editGrade(id) {');

function makeHarness(){
 const state={
  classes:[{id:'c1',name:'11A1'}],
  gradeBook:[
   {id:'g1',classId:'c1',sbd:'S01',title:'Kiểm tra 1',date:'02/10/2026',score:8},
   {id:'learning_sub1',classId:'c1',sbd:'S01',title:'Bài học',date:'03/10/2026',score:9,source:'learning'}
  ]
 };
 const messages=[];let seq=0,persistCount=0,refreshCount=0,permitted=true;
 const sandbox={
  state,
  XLSX:{SSF:{},utils:{sheet_to_json(sheet){return sheet.matrix;}}},
  document:{createElement(){return {id:'',className:'',innerHTML:'',remove(){}};},body:{append(){}}},
  $(){return {remove(){}};},
  esc(value){return String(value??'').replace(/[&<>"]/g,'');},
  canManageClass(id){return permitted&&id==='c1';},
  uid(prefix){return prefix+'_'+(++seq);},
  persist(){persistCount++;},
  refreshUI(){refreshCount++;},
  toast(message){messages.push(message);},
 };
 vm.createContext(sandbox);
 vm.runInContext(
  'let pendingGradeExcelImport=null;\n'+helpers+'\n'+importer+'\n'+confirmer+
  '\nthis.__api={importGradeWideWorkbook,confirmGradeExcelImport,cancelGradeExcelImport,getPending:()=>pendingGradeExcelImport};',
  sandbox
 );
 return {
  state,sandbox,messages,
  import(wb,cls){return sandbox.__api.importGradeWideWorkbook(wb,cls);},
  confirm(){return sandbox.__api.confirmGradeExcelImport();},
  pending(){return sandbox.__api.getPending();},
  setPermission(value){permitted=value;},
  counts(){return {persistCount,refreshCount};}
 };
}
const cls={id:'c1',name:'11A1',students:[{sbd:'S01',name:'An'},{sbd:'S02',name:'Bình'}]};
function workbook(rows,ids){
 const headers=['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1'];
 const dates=['Ngày','','','02/10/2026','05/10/2026'];
 return {Sheets:{
  BangDiem:{matrix:[headers,dates,...rows]},
  MaDiem:{matrix:[headers,dates,...ids]}
 }};
}

test('wide import recognizes Vietnamese headers, previews and replaces old points even when lower, then adds new points',()=>{
 const h=makeHarness();
 h.import(workbook(
  [[1,'S01','An','6,5',7],[2,'S02','Bình','',9]],
  [[1,'S01','An','g1',''],[2,'S02','Bình','','']]
 ),cls);
 assert.equal(h.pending().updates.length,1);
 assert.equal(h.pending().adds.length,2);
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,8,'preview must not write before confirmation');
 h.confirm();
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,6.5);
 assert.equal(h.state.gradeBook.filter(x=>x.classId==='c1'&&!String(x.id).startsWith('learning_')).length,3);
 assert.equal(h.state.gradeBook.find(x=>x.sbd==='S02'&&x.title==='Bài mới 1').score,9);
 assert.deepEqual(h.counts(),{persistCount:1,refreshCount:1});
 assert.match(h.messages.at(-1),/cập nhật 1 điểm cũ và thêm 2 điểm mới/);
});

test('wrong SBD in MaDiem is rejected without changing existing grades',()=>{
 const h=makeHarness();
 h.import(workbook([[1,'S02','Bình',7,'']],[[1,'S01','An','g1','']]),cls);
 assert.equal(h.pending().updates.length,0);
 assert.equal(h.pending().adds.length,0);
 assert.equal(h.pending().errors.length,1);
 h.confirm();
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,8);
 assert.equal(h.counts().persistCount,0);
});

test('invalid score and wrong student name are reported and never written',()=>{
 const h=makeHarness();
 h.import(workbook([[1,'S01','Tên sai',11,'']],[[1,'S01','Tên sai','g1','']]),cls);
 assert.equal(h.pending().updates.length,0);
 assert.equal(h.pending().adds.length,0);
 assert.match(h.pending().errors.join(' '),/họ tên không khớp/);
 h.confirm();
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,8);
 assert.equal(h.counts().persistCount,0);
});

test('a grade ID cannot be used to update another student record',()=>{
 const h=makeHarness();
 h.import(workbook([[1,'S02','Bình',7,'']],[[1,'S02','Bình','g1','']]),cls);
 assert.equal(h.pending().updates.length,0);
 assert.match(h.pending().errors.join(' '),/mã điểm không khớp/);
 h.confirm();
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,8);
 assert.equal(h.counts().persistCount,0);
});

test('confirmation cancels a stale preview when an existing grade changes',()=>{
 const h=makeHarness();
 h.import(workbook([[1,'S01','An',6,'']],[[1,'S01','An','g1','']]),cls);
 h.state.gradeBook.find(x=>x.id==='g1').score=9;
 h.confirm();
 assert.equal(h.state.gradeBook.find(x=>x.id==='g1').score,9);
 assert.equal(h.pending(),null);
 assert.equal(h.counts().persistCount,0);
 assert.match(h.messages.at(-1),/đã thay đổi sau khi xem trước/);
});

test('confirmation cancels a new-point duplicate created after preview',()=>{
 const h=makeHarness();
 h.import(workbook([[1,'S01','An','',7]],[[1,'S01','An','','']]),cls);
 h.state.gradeBook.push({id:'concurrent',classId:'c1',sbd:'S01',title:'Bài mới 1',date:'05/10/2026',score:7});
 const before=h.state.gradeBook.length;
 h.confirm();
 assert.equal(h.state.gradeBook.length,before);
 assert.equal(h.pending(),null);
 assert.equal(h.counts().persistCount,0);
 assert.match(h.messages.at(-1),/đã thay đổi hoặc có điểm trùng/);
});
