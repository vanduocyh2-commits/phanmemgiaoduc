import {randomUUID} from 'node:crypto';

export function tuitionPaymentSettingsForClass(d,classId=''){
 const own=classId?d.classPaymentSettings?.[classId]:null;
 const settings=own||d.paymentSettings||{};
 return {...settings,sourceScope:own?'class':'center',classId:own?classId:''};
}

export function sendTuitionPaymentNotices(d,actor,{scope='center',classId='',message=''}={}){
 if(actor?.role!=='admin')throw Error('Chỉ quản trị được thông báo tài khoản ngân hàng.');
 if(!['center','class'].includes(scope))throw Error('Chọn phạm vi toàn trung tâm hoặc một lớp.');
 const classes=scope==='center'?(d.classes||[]):(d.classes||[]).filter(c=>c.id===classId);
 if(!classes.length)throw Error(scope==='class'?'Không tìm thấy lớp cần thông báo.':'Trung tâm chưa có lớp để gửi thông báo.');
 const note=String(message||'').trim();
 if(note.length>2000)throw Error('Lời nhắn thêm tối đa 2000 ký tự.');
 const prepared=classes.map(c=>({c,settings:tuitionPaymentSettingsForClass(d,c.id)}));
 const missing=prepared.filter(({settings})=>!settings.fileId||!/^\\d{5,30}$/.test(String(settings.accountNumber||'')));
 if(missing.length)throw Error('Chưa có tài khoản ngân hàng/QR hợp lệ cho: '+missing.map(x=>x.c.name).join(', ')+'. Hãy cập nhật tài khoản riêng cho các lớp này hoặc tài khoản mặc định toàn trung tâm trước khi gửi.');
 const now=new Date().toISOString(),notifications=[];
 for(const {c,settings} of prepared){
  const content=[
   'Trung tâm gửi thông tin tài khoản ngân hàng nhận học phí của lớp '+c.name+'.',
   settings.accountName?'Chủ tài khoản: '+settings.accountName:'',
   'Số tài khoản: '+settings.accountNumber,
   settings.bank?'Ngân hàng: '+settings.bank:'',
   settings.branch?'Chi nhánh: '+settings.branch:'',
   'Nội dung chuyển khoản: '+c.name+' - SBD - Họ tên học sinh - Tháng học phí.',
   'Phụ huynh vui lòng kiểm tra đúng lớp và thông tin trước khi chuyển khoản.',
   note
  ].filter(Boolean).join('\\n');
  const row={id:'payment_'+randomUUID(),kind:'payment_broadcast',target:'PAYMENT',classId:c.id,recipients:['student','parent'],owner:actor.username,title:'Thông báo tài khoản ngân hàng học phí · '+c.name,content,createdAt:now,updatedAt:now,date:new Date(now).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})};
  (d.notifications??=[]).push(row);notifications.push(row);
 }
 d._revision=(d._revision||0)+1;
 return {sentClasses:notifications.length,recipientStudents:prepared.reduce((n,{c})=>n+(c.students||[]).length,0),notifications};
}
