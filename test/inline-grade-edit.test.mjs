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
const helpers=sourceBetween('function updateInlineGradeCell(cell,value,gradeId){','function saveInlineGrade(id,raw,meta={}){');
const saver=sourceBetween('function saveInlineGrade(id,raw,meta={}){','function editGrade(id) {');
const table=sourceBetween('function teacherGradeTableHTML(c){',' function prepareGradeExcelDownload(c){');
function makeHarness(){
 const state={classes:[{id:'c1',students:[{sbd:'S01',name:'An'},{sbd:'S02',name:'Binh'}]}],gradeBook:[
  {id:'g1',classId:'c1',sbd:'S01',title:'Kiểm tra 1',date:'22/11/2026',score:6.3},
  {id:'learning_sub1',classId:'c1',sbd:'S01',title:'Bài trên phần mềm',date:'22/11/2026',score:8,source:'learning'}
 ]};
 const messages=[];let persistCount=0,refreshCount=0,permitted=true;
 const sandbox={state,attendanceDate:'2026-12-01',
  canManageClass(id){return permitted&&id==='c1';},
  $(id){return null;},rankingHTML(){return '';},
  persist(){persistCount++;},refreshUI(){refreshCount++;},toast(message){messages.push(message);},
  uid(prefix){return prefix+'_new_'+(state.gradeBook.length+1);},
  prompt(){return 'Bài kiểm tra mới';},
  document:{createElement(){return {value:'',dataset:{},setAttribute(){},focus(){},select(){}};}},
  esc:value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),
  buildGradeWideTemplate(){return [
   ['BangDiem',[['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1'],['Ngày','','','22/11/2026',''],[1,'S01','An',6.3,''],[2,'S02','Binh','','']]],
   ['MaDiem',[['STT','SBD','Họ tên','Kiểm tra 1','Bài mới 1'],['Ngày','','','22/11/2026',''],[1,'S01','An','g1',''],[2,'S02','Binh','','']]]
  ];}};
 vm.createContext(sandbox);
 vm.runInContext(helpers+'\n'+saver+'\n'+table+'\nthis.api={saveInlineGrade,beginInlineGradeEdit,teacherGradeTableHTML};',sandbox);
 return {state,sandbox,messages,save:(id,raw,meta)=>sandbox.api.saveInlineGrade(id,raw,meta),
  begin:(id,td)=>sandbox.api.beginInlineGradeEdit(id,td),table:()=>sandbox.api.teacherGradeTableHTML({id:'c1'}),
  setPermission(v){permitted=v;},counts(){return {persistCount,refreshCount};}};
}
function cell(dataset={}){return {textContent:'',dataset:{...dataset},children:[],append(child){this.children.push(child);this.input=child;}};}

test('existing grade accepts decimal comma and updates only its original record',()=>{
 const h=makeHarness(),target=h.state.gradeBook[0];
 assert.equal(h.save('g1','7,25'),true);assert.equal(target.score,7.25);
 assert.deepEqual(h.counts(),{persistCount:1,refreshCount:0});
});
test('clearing an existing score removes only that grade record and leaves the cell blank',()=>{
 const h=makeHarness();assert.equal(h.save('g1',''),true);
 assert.equal(h.state.gradeBook.some(g=>g.id==='g1'),false);
 assert.equal(h.state.gradeBook.some(g=>g.id==='learning_sub1'),true);
 assert.deepEqual(h.counts(),{persistCount:1,refreshCount:0});
});
test('empty score cell accepts a new score and creates a grade for the correct student and class',()=>{
 const h=makeHarness();assert.equal(h.save('', '8.5',{classId:'c1',sbd:'S02',title:'Kiểm tra 1',date:'22/11/2026'}),true);
 const created=h.state.gradeBook.find(g=>g.sbd==='S02');
 assert.equal(created.score,8.5);assert.equal(created.classId,'c1');assert.equal(created.title,'Kiểm tra 1');
 assert.deepEqual(h.counts(),{persistCount:1,refreshCount:0});
});
test('new grade cell opens editor with metadata and saves on Enter',()=>{
 const h=makeHarness(),td=cell({classId:'c1',sbd:'S02',title:'Kiểm tra 1',date:'22/11/2026'});
 h.begin('',td);td.input.value='9';td.input.onkeydown({key:'Enter',preventDefault(){}});
 assert.equal(h.state.gradeBook.find(g=>g.sbd==='S02').score,9);
});
test('invalid scores are rejected without changing or persisting grades',()=>{
 const h=makeHarness();for(const v of ['abc','10.1','-1'])assert.equal(h.save('g1',v),false);
 assert.equal(h.state.gradeBook[0].score,6.3);assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});
test('teacher cannot edit a grade outside the permitted class',()=>{
 const h=makeHarness();h.setPermission(false);assert.equal(h.save('g1','9'),false);
 assert.equal(h.state.gradeBook[0].score,6.3);assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});
test('online-learning mirrored grades remain protected',()=>{
 const h=makeHarness();assert.equal(h.save('learning_sub1','9'),false);
 assert.equal(h.state.gradeBook[1].score,8);assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});
test('Escape cancels editing without saving',()=>{
 const h=makeHarness(),td=cell({classId:'c1',sbd:'S01',title:'Kiểm tra 1',date:'22/11/2026'});
 h.begin('g1',td);td.input.value='9';td.input.onkeydown({key:'Escape',preventDefault(){}});
 assert.equal(h.state.gradeBook[0].score,6.3);assert.deepEqual(h.counts(),{persistCount:0,refreshCount:0});
});
test('all score cells including empty cells are directly editable and no delete X button remains',()=>{
 const h=makeHarness(),out=h.table();
 assert.match(out,/onclick="window\.app\.beginInlineGradeEdit\(this\.dataset\.gradeId,this\)"/);
 assert.match(out,/data-sbd="S02"/);assert.match(out,/data-title="Kiểm tra 1"/);
 assert.doesNotMatch(out,/deleteGrade|>×</);
});
