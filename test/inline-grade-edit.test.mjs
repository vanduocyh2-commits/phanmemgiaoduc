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
const saver=sourceBetween('function saveInlineGrade(id,raw){','function beginInlineGradeEdit(id,cell){');
const editor=sourceBetween('function beginInlineGradeEdit(id,cell){','function editGrade(id) {');
const table=sourceBetween('function teacherGradeTableHTML(c){','function prepareGradeExcelDownload(c){');
const teacherRender=sourceBetween('function renderTeacher() {','function addGrade() {');

function makeHarness(){
 const state={
  classes:[{id:'c1',students:[{sbd:'S01',name:'An'}]}],
  gradeBook:[
   {id:'g1',classId:'c1',sbd:'S01',title:'Kiểm tra 1',date:'22/11/2026',score:6.3},
   {id:'learning_sub1',classId:'c1',sbd:'S01',title:'Bài trên phần mềm',date:'22/11/2026',score:8,source:'learning'}
  ]
 };
 const messages=[];let persistCount=0,refreshCount=0,permitted=true;
 const sandbox={
  state,
  canManageClass(id){return permitted&&id==='c1';},
  persist(){persistCount++;},
  refreshUI(){refreshCount++;},
  toast(message){messages.push(message);},
  document:{createElement(){return {value:'',dataset:{},setAttribute(){},focus(){},select(){}};}},
  esc:value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),
  buildGradeWideTemplate(){return [
   ['BangDiem',[
    ['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1','Bài mới 2'],
    ['Ngày','','','22/11/2026','',''],
    [1,'S01','An',6.3,'','']
   ]],
   ['MaDiem',[
    ['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1','Bài mới 2'],
    ['Ngày','','','22/11/2026','',''],
    [1,'S01','An','g1','','']
   ]]
  ];},
 };
 vm.createContext(sandbox);
 vm.runInContext(saver+'\n'+editor+'\n'+table+'\nthis.api={saveInlineGrade,beginInlineGradeEdit,teacherGradeTableHTML};',sandbox);
 return {
  state,sandbox,messages,
  save:(id,raw)=>sandbox.api.saveInlineGrade(id,raw),
  begin:(id,cell)=>sandbox.api.beginInlineGradeEdit(id,cell),
  table:()=>sandbox.api.teacherGradeTableHTML({id:'c1'}),
  setPermission(value){permitted=value;},
  counts(){return {persistCount,refreshCount};}
 };
}
function cell(text){
 return {textContent:text,dataset:{},children:[],append(child){this.children.push(child);this.input=child;}};
}

test('double-click editor saves decimal comma directly to original grade record',()=>{
 const h=makeHarness(),target=h.state.gradeBook[0],td=cell('6.3');
 h.begin('g1',td);
 assert.equal(td.dataset.editing,'1');
 assert.equal(td.input.value,'6.3');
 td.input.value='7,25';
 td.input.onkeydown({key:'Enter',preventDefault(){}});
 assert.equal(target.score,7.25);
 assert.deepEqual(h.counts(),{persistCount:1,refreshCount:1});
 assert.match(h.messages.at(-1),/Đã cập nhật điểm 7.25/);
});

test('invalid scores are rejected without changing or persisting the grade',()=>{
 const h=makeHarness();
 for(const value of ['abc','10.1','-1','']){
  assert.equal(h.save('g1',value),false);
  assert.equal(h.state.gradeBook[0].score,6.3);
 }
 assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
 assert.equal(h.messages.length,4);
});

test('teacher cannot edit a grade outside the permitted class',()=>{
 const h=makeHarness();h.setPermission(false);
 assert.equal(h.save('g1','9'),false);
 assert.equal(h.state.gradeBook[0].score,6.3);
 assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});

test('online-learning mirrored grades remain protected from inline editing',()=>{
 const h=makeHarness();
 assert.equal(h.save('learning_sub1','9'),false);
 assert.equal(h.state.gradeBook[1].score,8);
 assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});

test('Escape cancels inline editing without saving',()=>{
 const h=makeHarness(),td=cell('6.3');
 h.begin('g1',td);
 td.input.value='9';
 td.input.onkeydown({key:'Escape',preventDefault(){}});
 assert.equal(h.state.gradeBook[0].score,6.3);
 assert.equal(td.textContent,'6.3');
 assert.equal(td.dataset.editing,undefined);
 assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});

test('grade table connects only existing manual grade cells to the inline editor',()=>{
 const h=makeHarness(),output=h.table();
 assert.match(output,/ondblclick="window\.app\.beginInlineGradeEdit\(this\.dataset\.gradeId,this\)"/);
 assert.match(output,/data-grade-id="g1"/);
 assert.match(output,/Nhấp đúp vào ô điểm để sửa trực tiếp/);
 assert.ok(output.includes('window.app.deleteGrade'));
});

test('duplicate detail list below the table is removed while deletion stays available inside each grade cell',()=>{
 assert.doesNotMatch(teacherRender,/gradeDetails|Chi tiết sửa \/ xóa điểm đã nhập/);
 const h=makeHarness(),output=h.table();
 assert.match(output,/Xóa điểm này/);
 assert.ok(output.includes('window.app.deleteGrade'));
});
