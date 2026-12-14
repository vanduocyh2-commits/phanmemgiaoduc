import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';import * as Tuition from '../tuition.mjs';
test('finance checkboxes remain independent from monthly totals, which follow visible filters',async()=>{const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),functions=['feeRateClasses','feeBulkRows','tuitionMonthPaid','feeSnapshot','tuitionSummaryForRows','refreshFinanceTotals','toggleFeeStudent','toggleFeeClass'];const src=functions.map(name=>{const line=html.split('\n').find(line=>line.trimStart().startsWith('function '+name+'('));assert.ok(line,name);return line}).join('\n');const filter=html.split('\n').find(line=>line.trimStart().startsWith("let feeSelectionMonth="));assert.ok(filter);const fields=Object.fromEntries(['fee-bulk-rate','fee-bulk-photo','fee-bulk-other','admin-fee-month','admin-fee-class','fin-total-due','fin-total-paid','fin-total-unpaid','fin-total-overdue','fin-total-credit','fee-total-scope'].map(id=>[id,{value:'',innerText:'',textContent:''}]));fields['admin-fee-month'].value='Tháng 10/2026';fields['admin-fee-class'].value='ALL';const state={sessionRole:'admin',classes:[{id:'a',name:'A',tuitionRate:100000,tuitionPhoto:10000,students:[{sbd:'same',attendanceRecords:[{date:'2026-10-01',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'}],fees:{'Tháng 10/2026':{amount:100000,status:'Chưa đóng'}}}]},{id:'b',name:'B',tuitionRate:200000,students:[{sbd:'same',attendanceRecords:[{date:'2026-10-01',status:'Có mặt',recordedBy:'teacher',recordedRole:'teacher'}],fees:{'Tháng 10/2026':{amount:200000,status:'Chưa đóng'}}}]}]};const selectedFeeStudents=new Set(),selectedFeeClasses=new Set(),tuitionDraftExtras=new Map();const context=vm.createContext({state,Tuition,selectedFeeStudents,selectedFeeClasses,tuitionDraftExtras,CUR:'Tháng 10/2026',$:id=>fields[id],money:n=>String(n),allStudents:()=>state.classes.flatMap(c=>c.students.map(s=>({c,s}))),fee:(s,m)=>s.fees[m]||{amount:0},feeSelectionKey:Tuition.feeSelectionKey,tuitionExtraKey:(c,s)=>JSON.stringify([fields['admin-fee-month'].value,c.id,s.sbd]),financeRowMatches:(c,s)=>fields['admin-fee-class'].value==='ALL'||c.name===fields['admin-fee-class'].value,financeRows:()=>state.classes.flatMap(c=>c.students.map(s=>({c,s}))).filter(({c})=>fields['admin-fee-class'].value==='ALL'||c.name===fields['admin-fee-class'].value),renderAdminFinance:()=>vm.runInContext('refreshFinanceTotals()',context)});vm.runInContext(src+'\n'+filter,context);vm.runInContext("toggleFeeClass({checked:true,dataset:{feeClass:'a'}})",context);assert.equal(fields['fin-total-due'].innerText,'300000');vm.runInContext("toggleFeeClass({checked:true,dataset:{feeClass:'b'}})",context);assert.equal(fields['fin-total-due'].innerText,'300000');assert.match(fields['fee-total-scope'].textContent,/2 lớp/);const rows=vm.runInContext('feeBulkRows()',context);assert.deepEqual(Array.from(rows,r=>r.amount),[110000,200000]);fields['admin-fee-class'].value='B';vm.runInContext('changeFinanceFilter()',context);assert.equal(selectedFeeStudents.size,2);assert.equal(fields['fin-total-due'].innerText,'200000');vm.runInContext("toggleFeeClass({checked:false,dataset:{feeClass:'b'}})",context);assert.equal(fields['fin-total-due'].innerText,'200000');assert.equal(vm.runInContext('feeRateClasses()[0].id',context),'a');vm.runInContext("toggleFeeClass({checked:false,dataset:{feeClass:'a'}})",context);assert.equal(fields['fin-total-due'].innerText,'200000');vm.runInContext("toggleFeeClass({checked:true,dataset:{feeClass:'a'}})",context);assert.equal(fields['fin-total-due'].innerText,'200000');fields['admin-fee-month'].value='Tháng 11/2026';vm.runInContext('changeFinanceFilter()',context);assert.equal(selectedFeeStudents.size,0);assert.equal(fields['fin-total-due'].innerText,'0');});

test('select all tuition students selects every active student in the center, regardless of current filters',async()=>{const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),line=(()=>{const start=html.indexOf('function selectFeeAll('),end=start>=0?html.indexOf('async function persistSelectedTuition',start):-1;return start>=0&&end>start?html.slice(start,end).trim():''})();assert.ok(line,'selectFeeAll function');assert.ok(html.includes('selectFeeVisible,selectFeeAll,applyFeeBulkChanges,previewBulkFees'),'selectFeeAll is exposed to the finance UI');const students=[{c:{id:'a'},s:{sbd:'01'}},{c:{id:'a'},s:{sbd:'02'}},{c:{id:'b'},s:{sbd:'01'}}],selectedFeeStudents=new Set();let renders=0,notice='';const context=vm.createContext({state:{sessionRole:'admin'},selectedFeeStudents,allStudents:()=>students,feeSelectionKey:(c,s)=>JSON.stringify([c.id,s.sbd]),renderAdminFinance:()=>renders++,toast:message=>{notice=message;}});vm.runInContext(line,context);vm.runInContext('selectFeeAll()',context);assert.deepEqual([...selectedFeeStudents],['["a","01"]','["a","02"]','["b","01"]']);assert.equal(renders,1);assert.match(notice,/3 học sinh trong toàn trung tâm/);});

test('bulk tuition panel supports selected, visible and center-wide scopes plus add/replace fee modes',async()=>{const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),tuition=await readFile(new URL('../tuition.mjs',import.meta.url),'utf8');assert.match(html,/id="fee-bulk-target"[^>]*>[\s\S]*?<option value="selected">[\s\S]*?<option value="visible">[\s\S]*?<option value="all">/);assert.match(html,/id="fee-bulk-other-mode"[^>]*>[\s\S]*?<option value="add">[\s\S]*?<option value="replace">/);assert.match(html,/scope==='visible'\?financeRows\(\)\.filter\(\(\{c\}\)=>selectedFeeClasses\.has\(c\.id\)\)/);assert.match(tuition,/otherMode==='add'\?previousOther\+Number\(otherFee\):Number\(otherFee\)/);});

test('monthly tuition summary follows the visible class filter independently of bulk checkbox selection',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const helper=['tuitionMonthPaid','feeSnapshot','tuitionSummaryForRows'].map(name=>{const row=html.split(String.fromCharCode(10)).find(row=>row.trimStart().startsWith('function '+name+'('));assert.ok(row,name);return row;}).join(String.fromCharCode(10)),start=html.indexOf('function refreshFinanceTotals('),line=start>=0?html.slice(start).split(String.fromCharCode(10),1)[0].trim():'';
 assert.ok(line,'refreshFinanceTotals function');assert.ok(helper,'tuitionMonthPaid helper');
 const studentA={sbd:'A01',name:'Student A',fees:{'Tháng 11/2026':{amount:450000,status:'Chưa đóng',paidAmount:0}}};
 const studentB={sbd:'B01',name:'Student B',fees:{'Tháng 11/2026':{amount:100000,status:'Chưa đóng',paidAmount:30000}}};
 const classA={id:'a',name:'A',students:[studentA]},classB={id:'b',name:'B',students:[studentB]};
 const fields=Object.fromEntries(['admin-fee-month','admin-fee-class','fin-total-due','fin-total-paid','fin-total-unpaid','fin-total-overdue','fin-total-credit','fee-total-scope','fee-class-options'].map(id=>[id,{value:'Tháng 11/2026',innerText:'',textContent:'',after(){}}]));
 fields['admin-fee-class'].value='B';
 const state={classes:[classA,classB]};
 const selectedFeeStudents=new Set([Tuition.feeSelectionKey(classA,studentA)]);
 const context=vm.createContext({state,selectedFeeStudents,Tuition,$:id=>fields[id],fee:(s,m)=>s.fees?.[m]||{},money:n=>String(n),
  financeRows:()=>state.classes.filter(c=>fields['admin-fee-class'].value==='ALL'||c.name===fields['admin-fee-class'].value).flatMap(c=>c.students.map(s=>({c,s})))});
 vm.runInContext(helper+'\n'+line,context);
 vm.runInContext('refreshFinanceTotals()',context);
 assert.equal(fields['fin-total-due'].innerText,'100000');
 assert.equal(fields['fin-total-paid'].innerText,'30000');
 assert.equal(fields['fin-total-unpaid'].innerText,'70000');
 assert.match(fields['fee-total-scope'].textContent,/1 lớp · 1 học sinh/);
});


test('recalculate selected tuition persists the exact rate and fee options shown in the bulk preview',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const start=html.indexOf('function recalculateSelectedFees('),line=start>=0?html.slice(start).split(String.fromCharCode(10),1)[0].trim():'';
 assert.ok(line,'recalculateSelectedFees function');
 const selected=[{c:{id:'9a2'},s:{sbd:'A01'}},{c:{id:'9a3'},s:{sbd:'B01'}}];
 const preview=[
  {c:selected[0].c,s:selected[0].s,rate:40000,photo:10000,openingDebt:0,otherFee:0,otherLabel:'Khoản thu khác',discountType:'none',discountValue:0,skip:false,error:''},
  {c:selected[1].c,s:selected[1].s,rate:40000,photo:10000,openingDebt:0,otherFee:5000,otherLabel:'Tài liệu',discountType:'percent',discountValue:10,skip:false,error:''}
 ];
 let submitted=null,scope='';
 const context=vm.createContext({
  state:{classes:[]},selectedFeeStudents:new Set(),
  Tuition:{selectedTuitionRows:()=>selected},
  feeBulkRows:(includeAll,ignoreReset,sourceRows)=>{assert.equal(includeAll,true);assert.equal(ignoreReset,false);assert.deepEqual(sourceRows,selected);return preview;},
  persistSelectedTuition:(students,label)=>{submitted=students;scope=label;return 'submitted';},
  toast:message=>message
 });
 vm.runInContext(line,context);
 assert.equal(vm.runInContext('recalculateSelectedFees()',context),'submitted');
 assert.deepEqual(JSON.parse(JSON.stringify(submitted)),[
  {classId:'9a2',sbd:'A01',options:{rate:40000,photo:10000,openingDebt:0,carry:true,otherFee:0,otherLabel:'Khoản thu khác',discountType:'none',discountValue:0}},
  {classId:'9a3',sbd:'B01',options:{rate:40000,photo:10000,openingDebt:0,carry:true,otherFee:5000,otherLabel:'Tài liệu',discountType:'percent',discountValue:10}}
 ]);
 assert.match(scope,/bản xem trước/);
});



test('bulk tuition preview subtracts available credit and existing receipts from remaining due',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const line=html.split(String.fromCharCode(10)).find(row=>row.trimStart().startsWith('function feeBulkPreviewTotals('));
 assert.ok(line,'feeBulkPreviewTotals function');
 const rows=[
  {s:{fees:{'Tháng 11/2026':{paidAmount:30000}}},amount:400000,creditApplied:50000},
  {s:{fees:{'Tháng 11/2026':{paidAmount:25000}}},amount:100000,creditApplied:0}
 ];
 const context=vm.createContext({Tuition:{received:record=>Number(record.paidAmount)||0},fee:(student,month)=>student.fees[month]||{}});
 vm.runInContext(line,context);
 context.rows=rows;
 const result=vm.runInContext("feeBulkPreviewTotals(rows,'Tháng 11/2026')",context);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),{due:500000,credit:50000,paid:55000,remaining:395000});
});
