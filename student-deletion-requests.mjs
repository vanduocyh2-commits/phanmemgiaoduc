import {randomUUID} from 'node:crypto';
import {archiveCenterStudent} from './student-archive.mjs';

function actorName(actor){return String(actor?.account?.name||actor?.name||actor?.username||'').trim()||'Không rõ';}
function todayInVietnam(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});}

export function requestStudentDeletion(d,actor,{classId,sbd,reason=''}={}){
 if(!actor||!['admin','teacher'].includes(actor.role))throw Error('Chỉ giáo viên hoặc quản trị được gửi yêu cầu xóa học sinh.');
 if(typeof classId!=='string'||!classId||typeof sbd!=='string'||!sbd)throw Error('Thiếu lớp hoặc SBD học sinh.');
 const c=(d.classes||[]).find(row=>row.id===classId),student=c?.students?.find(row=>String(row.sbd)===sbd);
 if(!c||!student)throw Error('Không tìm thấy học sinh trong danh sách lớp.');
 if(typeof reason!=='string'||reason.length>1000)throw Error('Lý do tối đa 1000 ký tự.');
 d.studentDeletionRequests=Array.isArray(d.studentDeletionRequests)?d.studentDeletionRequests:[];
 const pending=d.studentDeletionRequests.find(row=>row.classId===classId&&String(row.sbd)===sbd&&row.status==='pending');
 if(pending)return pending;
 const request={id:'student_delete_'+randomUUID(),classId,className:c.name,sbd,name:student.name||'',reason:reason.trim(),status:'pending',requestedAt:new Date().toISOString(),requestedBy:actorName(actor),requestedByRole:actor.role};
 d.studentDeletionRequests.push(request);d._revision=(d._revision||0)+1;return request;
}

export function reviewStudentDeletion(d,actor,{requestId,decision,note=''}={}){
 if(actor?.role!=='admin')throw Error('Chỉ quản trị được duyệt yêu cầu xóa học sinh.');
 if(typeof note!=='string'||note.length>1000)throw Error('Ghi chú tối đa 1000 ký tự.');
 const request=(d.studentDeletionRequests||[]).find(row=>row.id===requestId&&row.status==='pending');
 if(!request)throw Error('Yêu cầu không còn chờ duyệt.');
 if(!['approve','reject'].includes(decision))throw Error('Chọn duyệt hoặc từ chối yêu cầu.');
 const at=new Date().toISOString(),by=actorName(actor);
 if(decision==='approve'){
  const c=(d.classes||[]).find(row=>row.id===request.classId),student=c?.students?.find(row=>String(row.sbd)===String(request.sbd));
  if(!student)throw Error('Học sinh không còn trong lớp; yêu cầu chưa được duyệt.');
  archiveCenterStudent(d,actor,{classId:request.classId,sbd:request.sbd,reason:'Quản trị duyệt yêu cầu xóa khỏi danh sách lớp'+(request.reason?': '+request.reason:''),leaveDate:todayInVietnam()});
  request.status='approved';
 }else request.status='rejected';
 request.reviewedAt=at;request.reviewedBy=by;request.reviewNote=note.trim();d._revision=(d._revision||0)+1;return d;
}
