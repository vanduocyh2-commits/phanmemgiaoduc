import test from 'node:test';
import assert from 'node:assert/strict';
import {tuitionPaymentSettingsForClass,sendTuitionPaymentNotices} from '../tuition-payment-settings.mjs';
import {notificationVisible} from '../public/center-workflows.mjs';

function fixture(){
 const d={_revision:0,notifications:[],classes:[
  {id:'a',name:'8A',students:[{sbd:'001'},{sbd:'002'}]},
  {id:'b',name:'9B',students:[{sbd:'003'}]}
 ],paymentSettings:{accountName:'TRUNG TAM',accountNumber:'111111',bank:'Bank One',branch:'CN 1',fileId:'qr-center'},
 classPaymentSettings:{a:{accountName:'LOP 8A',accountNumber:'222222',bank:'Bank Two',branch:'CN 2',fileId:'qr-a'}}};
 return d;
}

test('class-specific bank details override the center default without affecting other classes',()=>{
 const d=fixture();
 assert.equal(tuitionPaymentSettingsForClass(d,'a').accountNumber,'222222');
 assert.equal(tuitionPaymentSettingsForClass(d,'a').sourceScope,'class');
 assert.equal(tuitionPaymentSettingsForClass(d,'b').accountNumber,'111111');
 assert.equal(tuitionPaymentSettingsForClass(d,'b').sourceScope,'center');
 assert.equal(tuitionPaymentSettingsForClass(d).accountNumber,'111111');
});

test('center-wide bank announcement fans out one class-specific notice per class',()=>{
 const d=fixture(),result=sendTuitionPaymentNotices(d,{role:'admin',username:'admin'},{scope:'center'});
 assert.equal(result.sentClasses,2);
 assert.equal(result.recipientStudents,3);
 const a=d.notifications.find(n=>n.classId==='a'),b=d.notifications.find(n=>n.classId==='b');
 assert.equal(a.kind,'payment_broadcast');assert.deepEqual(a.recipients,['student','parent']);
 assert.match(a.content,/Số tài khoản: 222222/);
 assert.match(b.content,/Số tài khoản: 111111/);
 assert.equal(d._revision,1);
});

test('one-class notice only targets the selected class and rejects unavailable account data',()=>{
 const d=fixture();
 const result=sendTuitionPaymentNotices(d,{role:'admin',username:'admin'},{scope:'class',classId:'b',message:'Thu học phí tháng này'});
 assert.equal(result.sentClasses,1);
 assert.equal(d.notifications[0].classId,'b');
 assert.match(d.notifications[0].content,/Thu học phí tháng này/);
 d.classPaymentSettings.b={accountName:'',accountNumber:'bad',bank:'',branch:'',fileId:'qr-b'};
 assert.throws(()=>sendTuitionPaymentNotices(d,{role:'admin',username:'admin'},{scope:'class',classId:'b'}),/tài khoản ngân hàng\/QR hợp lệ/);
});

test('bank announcements are admin-only and center-wide send refuses partial delivery',()=>{
 const d=fixture();d.paymentSettings=null;d.classPaymentSettings.a={accountName:'A',accountNumber:'222222',fileId:'qr-a'};
 assert.throws(()=>sendTuitionPaymentNotices(d,{role:'teacher',username:'t'},{scope:'class',classId:'a'}),/Chỉ quản trị/);
 assert.throws(()=>sendTuitionPaymentNotices(d,{role:'admin',username:'admin'},{scope:'center'}),/9B/);
 assert.equal(d.notifications.length,0);
});

test('payment bank notices are visible only to the matching class students and parents',()=>{
 const notice={kind:'payment_broadcast',classId:'a'};
 assert.equal(notificationVisible(notice,{role:'student',cid:'a',sbd:'001'},['a']),true);
 assert.equal(notificationVisible(notice,{role:'parent',cid:'a',sbd:'001'},['a']),true);
 assert.equal(notificationVisible(notice,{role:'student',cid:'b',sbd:'003'},['b']),false);
 assert.equal(notificationVisible(notice,{role:'teacher',cid:'a',username:'t'},['a']),false);
});
