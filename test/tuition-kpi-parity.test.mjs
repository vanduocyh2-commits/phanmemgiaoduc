import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as Tuition from '../tuition.mjs';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const line = name => {
  const found = html.split('\n').find(row => row.trimStart().startsWith('function ' + name + '('));
  assert.ok(found, name + ' function must exist');
  return found.trim();
};

test('monthly ledger and KPI share the same historical active-student roster', () => {
  const currentClass = {id:'c1', name:'9A2', students:[{sbd:'CURRENT', name:'Current', enrolledAt:'2026-01-01'}]};
  const archived = {
    id:'archive-1', classId:'c1', classInfo:{id:'c1',name:'9A2'},
    student:{sbd:'FORMER',name:'Former',enrolledAt:'2026-01-01'},
    archivedAt:'2026-11-16T00:00:00.000Z', leaveEffectiveDate:'2026-11-15'
  };
  const state = {classes:[currentClass], archivedStudents:[archived]};
  const context = vm.createContext({
    state,
    allStudents:()=>state.classes.flatMap(c=>(c.students||[]).map(s=>({c,s}))),
    financeDay:value=>String(value||'').slice(0,10)
  });
  vm.runInContext(line('financeActiveInMonth')+'\n'+line('financeRosterRows'), context);
  const november = vm.runInContext("financeRosterRows('Tháng 11/2026')", context);
  const december = vm.runInContext("financeRosterRows('Tháng 12/2026')", context);
  assert.equal(november.length, 2);
  assert.equal(november.some(row=>row.s.sbd==='FORMER'&&row.s._archived===true), true);
  assert.equal(december.length, 1);
  assert.equal(december[0].s.sbd, 'CURRENT');
  assert.match(line('financeRows'), /financeRosterRows\(\)\.filter\(\(\{c,s\}\)=>financeRowMatches\(c,s\)\)/);
  assert.match(line('overviewData'), /financeRosterRows\(overviewMonth\)/);
  assert.match(line('overviewData'), /classes=state\.classes\.filter/);
});

test('KPI and monthly ledger use the same capped cash and outstanding-balance totals without mutating source records', () => {
  const context = vm.createContext({
    Tuition,
    fee:(student,month)=>{
      student.fees=student.fees||{};
      if(!student.fees[month])student.fees[month]={amount:0,status:'Chưa đóng'};
      return student.fees[month];
    }
  });
  vm.runInContext(line('tuitionMonthPaid')+'\n'+line('feeSnapshot')+'\n'+line('tuitionSummaryForRows'), context);
  const rows = [
    {s:{fees:{'Tháng 11/2026':{amount:100,status:'Đã đóng',paidAmount:130}}}},
    {s:{fees:{'Tháng 11/2026':{amount:200,status:'Chưa đóng',paidAmount:50}}}},
    {s:{fees:{'Tháng 11/2026':{amount:300,status:'Quá hạn',paidAmount:0}}}},
    {s:{fees:{'Tháng 11/2026':{amount:100,status:'Đã đóng',paidAmount:0}}}},
    {s:{fees:{'Tháng 11/2026':{amount:0,status:'Đã đóng',paidAmount:0}}}},
    {s:{fees:{'Tháng 11/2026':{amount:100,status:'Đã đóng',creditApplied:100}}}},
    {s:{sbd:'NO-RECORD'}}
  ];
  context.rows = rows;
  const result = vm.runInContext("tuitionSummaryForRows(rows,'Tháng 11/2026')", context);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    due:700, total:700, paid:150, unpaid:250, overdue:300, credit:0, paidStudents:3, overdueStudents:1
  });
  assert.equal(rows[6].s.fees, undefined, 'KPI reads missing monthly fees without mutating the source student');
  assert.match(line('refreshFinanceTotals'), /tuitionSummaryForRows\(rows,m\)/);
  const renderStart = html.indexOf('function renderAdminFinance()');
  const renderEnd = html.indexOf('function rememberTuitionNote', renderStart);
  assert.ok(renderStart>=0 && renderEnd>renderStart);
  assert.match(html.slice(renderStart,renderEnd), /tuitionSummaryForRows\(visibleRows,m\)/);
  assert.match(line('overviewData'), /tuitionSummaryForRows\(students,overviewMonth\)/);
  assert.doesNotMatch(line('overviewData'), /Tuition\.received\(record\)/);
});
