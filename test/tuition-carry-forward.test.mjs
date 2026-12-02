import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTuition,setPayment,collectible,outstanding,availableCredit} from '../tuition.mjs';

function student(){
 return {enrolledAt:'2026-11-01',attendanceRecords:[
  ...Array.from({length:5},(_,i)=>({date:`2026-11-${String(i+1).padStart(2,'0')}`,session:'1',status:'Có mặt',recordedRole:'teacher'})),
  ...Array.from({length:2},(_,i)=>({date:`2027-01-${String(i+1).padStart(2,'0')}`,session:'1',status:'Có mặt',recordedRole:'teacher'}))
 ],fees:{}};
}

test('unpaid November balance remains visible while being carried into December exactly once',()=>{
 const s=student();
 setTuition(s,'Tháng 11/2026',{rate:100000,carry:true});
 setPayment(s,'Tháng 11/2026',300000,'Thu một phần');
 s.fees['Tháng 11/2026'].status='Quá hạn';
 setTuition(s,'Tháng 12/2026',{rate:100000,carry:true});
 assert.equal(s.fees['Tháng 11/2026'].transferredTo,'Tháng 12/2026');
 assert.equal(collectible(s.fees['Tháng 11/2026']),500000);
 assert.equal(outstanding(s.fees['Tháng 11/2026']),200000);
 assert.equal(s.fees['Tháng 12/2026'].calculation.arrears,200000);
 assert.equal(s.fees['Tháng 12/2026'].amount,200000);
 assert.equal(outstanding(s.fees['Tháng 12/2026']),200000);
});

test('overpayment creates rolling credit and offsets the next month without repeating old debt',()=>{
 const s=student();
 setTuition(s,'Tháng 11/2026',{rate:100000,carry:true});
 setPayment(s,'Tháng 11/2026',300000);
 s.fees['Tháng 11/2026'].status='Quá hạn';
 setTuition(s,'Tháng 12/2026',{rate:100000,carry:true});
 setPayment(s,'Tháng 12/2026',300000);
 setTuition(s,'Tháng 1/2027',{rate:100000,carry:true});
 assert.equal(s.fees['Tháng 12/2026'].calculation.arrears,200000);
 assert.equal(s.fees['Tháng 12/2026'].creditRemaining,100000);
 assert.equal(availableCredit(s,'Tháng 1/2027'),100000);
 assert.equal(s.fees['Tháng 1/2027'].amount,200000);
 assert.equal(s.fees['Tháng 1/2027'].creditApplied,100000);
 assert.equal(outstanding(s.fees['Tháng 1/2027']),100000);
 assert.equal(s.fees['Tháng 11/2026'].transferredTo,'Tháng 12/2026');
 assert.equal(s.fees['Tháng 12/2026'].transferredTo,undefined);
});

test('late payment recorded in the original month reduces the next month arrears',()=>{
 const s=student();
 setTuition(s,'Tháng 11/2026',{rate:100000,carry:true});
 setPayment(s,'Tháng 11/2026',300000);
 s.fees['Tháng 11/2026'].status='Quá hạn';
 setTuition(s,'Tháng 12/2026',{rate:100000,carry:true});
 assert.equal(s.fees['Tháng 12/2026'].calculation.arrears,200000);
 setPayment(s,'Tháng 12/2026',200000,'Thu nợ tháng 11');
 setPayment(s,'Tháng 11/2026',400000,'Bổ sung thu tháng 11');
 assert.equal(outstanding(s.fees['Tháng 11/2026']),100000);
 assert.equal(s.fees['Tháng 12/2026'].calculation.arrears,100000);
 assert.equal(outstanding(s.fees['Tháng 12/2026']),0);
 assert.equal(s.fees['Tháng 12/2026'].creditRemaining,100000);
});
