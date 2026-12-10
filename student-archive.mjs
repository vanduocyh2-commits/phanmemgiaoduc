const clone=x=>JSON.parse(JSON.stringify(x));
const relatedKeys=['gradeBook','learningSubmissions','learningAttempts','learningReports','lessonProgress','notifications','teacherSubmissions','teacherExams'];
export const activeArchive=(d,cid,sbd)=>(d.archivedStudents||[]).find(a=>!a.restoredAt&&a.classId===cid&&a.student.sbd===sbd);
function director(actor){if(actor?.role!=='admin')throw Error('Chỉ quản trị được lưu trữ và khôi phục học sinh.');}
function effectiveDate(value,label='Ngày hiệu lực'){
 const text=String(value||'').trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(text))throw Error(label+' không hợp lệ. Hãy chọn ngày theo định dạng YYYY-MM-DD.');
 const [year,month,day]=text.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
 if(year<1900||date.getUTCFullYear()!==year||date.getUTCMonth()+1!==month||date.getUTCDate()!==day)throw Error(label+' không tồn tại.');
 return text;
}
function todayInVietnam(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});}
export function archiveCenterStudent(d,actor,{classId,sbd,reason='Bỏ học',leaveDate=todayInVietnam()}={}){
 const managed=actor?.role==='admin'||actor?.role==='teacher'&&actor.account?.id&&d.classes.some(c=>c.id===classId&&c.teacherId===actor.account.id);if(!managed)throw Error('Chỉ quản trị hoặc giáo viên phụ trách lớp được lưu trữ học sinh.');if(typeof reason!=='string'||reason.length>2000)throw Error('Lý do tối đa 2000 ký tự.');
 const c=d.classes.find(c=>c.id===classId),s=c?.students?.find(s=>s.sbd===sbd);if(!s)throw Error('Học sinh không còn trong danh sách đang học.');
 if(activeArchive(d,classId,sbd))throw Error('Học sinh đã có trong kho bỏ học.');
 const effectiveLeaveDate=effectiveDate(leaveDate,'Ngày nghỉ');if(effectiveLeaveDate>todayInVietnam())throw Error('Ngày nghỉ không được ở tương lai.');
 const classInfo=clone(c);delete classInfo.students;const teacher=d.accounts?.find(a=>a.id===c.teacherId);if(teacher){classInfo.teacher=teacher.name||classInfo.teacher;classInfo.teacherInfo=clone(teacher);}const applicants=(d.admissionAccounts||[]).filter(a=>a.classId===classId&&a.sbd===sbd),appIds=new Set(applicants.map(a=>a.id));
 const credentials={};for(const key of ['student:'+classId+':'+sbd,...applicants.map(a=>'applicant:'+a.id)])if(d._auth?.[key])credentials[key]=d._auth[key];
 const assignmentSnapshots=clone((d.assignments||[]).filter(a=>a.classId===classId&&(a.students||[]).includes(sbd)).map(a=>({...a,students:[sbd]})));
 const archivedAt=new Date().toISOString();const archive={id:'archived_'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)),classId,classInfo,student:clone(s),reason:reason.trim()||'Bỏ học',leaveEffectiveDate:effectiveLeaveDate,archivedAt,archivedBy:actor.username||'admin',statusHistory:[{status:'inactive',effectiveDate:effectiveLeaveDate,recordedAt:archivedAt,by:actor.username||'admin'}],records:{},assignments:assignmentSnapshots,admissionAccounts:clone(applicants),credentials,enrollmentApplications:[]};
 for(const key of relatedKeys){archive.records[key]=clone((d[key]||[]).filter(r=>r.classId===classId&&r.sbd===sbd));d[key]=(d[key]||[]).filter(r=>!(r.classId===classId&&r.sbd===sbd));}
 archive.enrollmentApplications=clone((d.enrollmentApplications||[]).filter(a=>appIds.has(a.applicantId)||((a.ownerClassId||a.classId)===classId&&(a.ownerSbd||a.sbd)===sbd)));
 d.enrollmentApplications=(d.enrollmentApplications||[]).filter(a=>!archive.enrollmentApplications.some(x=>x.id===a.id));d.admissionAccounts=(d.admissionAccounts||[]).filter(a=>!appIds.has(a.id));
 for(const assignment of d.assignments||[])if(assignment.classId===classId)assignment.students=(assignment.students||[]).filter(id=>id!==sbd);
 c.students=c.students.filter(p=>p.sbd!==sbd);d.archivedStudents??=[];d.archivedStudents.push(archive);for(const key of Object.keys(credentials))delete d._auth[key];d._revision=(d._revision||0)+1;return d;
}
export function updateArchivedStudentLeaveDate(d,actor,{archiveId,leaveDate}={}){
 director(actor);const a=(d.archivedStudents||[]).find(row=>row.id===archiveId&&!row.restoredAt);if(!a)throw Error('Hồ sơ không còn trong kho bỏ học hoặc đã được khôi phục.');if(a.deletingAt)throw Error('Hồ sơ đang xóa vĩnh viễn, không thể sửa ngày nghỉ.');const nextDate=effectiveDate(leaveDate,'Ngày nghỉ');if(nextDate>todayInVietnam())throw Error('Ngày nghỉ không được ở tương lai.');const enrolled=String(a.student?.enrolledAt||a.student?.admissionDate||a.student?.admittedAt||a.student?.joinedAt||'').slice(0,10);if(/^\\d{4}-\\d{2}-\\d{2}$/.test(enrolled)&&nextDate<enrolled)throw Error('Ngày nghỉ không thể trước ngày nhập học.');a.leaveEffectiveDate=nextDate;a.statusHistory=Array.isArray(a.statusHistory)?a.statusHistory:[];const inactive=a.statusHistory.find(event=>event?.status==='inactive');if(inactive)inactive.effectiveDate=nextDate;else a.statusHistory.push({status:'inactive',effectiveDate:nextDate,recordedAt:new Date().toISOString(),by:actor.username||'admin'});a.leaveDateUpdatedAt=new Date().toISOString();a.leaveDateUpdatedBy=actor.username||'admin';d._revision=(d._revision||0)+1;return d;
}
export function restoreCenterStudent(d,actor,{archiveId,restoreDate=todayInVietnam()}={}){
 director(actor);const a=(d.archivedStudents||[]).find(a=>a.id===archiveId&&!a.restoredAt);if(!a)throw Error('Hồ sơ không còn trong kho bỏ học.');const effectiveRestoreDate=effectiveDate(restoreDate,'Ngày khôi phục');if(effectiveRestoreDate>todayInVietnam())throw Error('Ngày khôi phục không được ở tương lai.');if(effectiveRestoreDate<(a.leaveEffectiveDate||String(a.archivedAt||'').slice(0,10)))throw Error('Ngày khôi phục phải từ ngày nghỉ trở đi.');if(a.deletingAt)throw Error('Hồ sơ đang xóa vĩnh viễn, không thể khôi phục.');const c=d.classes.find(c=>c.id===a.classId);if(!c)throw Error('Lớp cũ không còn tồn tại. Hãy tạo lại lớp hoặc liên hệ quản trị để khôi phục hồ sơ.');
 if(c.students.some(s=>s.sbd===a.student.sbd))throw Error('Lớp đã có học sinh cùng SBD; cần kiểm tra trước khi khôi phục.');
 if((a.admissionAccounts||[]).some(x=>(d.admissionAccounts||[]).some(v=>v.id===x.id||v.username===x.username)))throw Error('Tài khoản đăng ký trùng; cần kiểm tra trước khi khôi phục.');
 for(const [key,rows]of Object.entries(a.records||{})){if(!relatedKeys.includes(key))continue;if(rows.some(row=>(d[key]||[]).some(v=>v.id&&v.id===row.id)))throw Error('Lịch sử học tập có mã trùng; chưa thể khôi phục.');}
 if((a.enrollmentApplications||[]).some(x=>(d.enrollmentApplications||[]).some(v=>v.id===x.id)))throw Error('Đơn đăng ký có mã trùng; chưa thể khôi phục.');
 c.students.push(clone(a.student));for(const [key,rows]of Object.entries(a.records||{}))if(relatedKeys.includes(key))d[key]=[...(d[key]||[]),...clone(rows)];
 d.admissionAccounts=[...(d.admissionAccounts||[]),...clone(a.admissionAccounts||[])];d.enrollmentApplications=[...(d.enrollmentApplications||[]),...clone(a.enrollmentApplications||[])];d._auth??={};Object.assign(d._auth,clone(a.credentials||{}));a.restoredAt=new Date().toISOString();a.restoreEffectiveDate=effectiveRestoreDate;a.restoredBy=actor.username||'admin';a.statusHistory=Array.isArray(a.statusHistory)?a.statusHistory:[];a.statusHistory.push({status:'active',effectiveDate:effectiveRestoreDate,recordedAt:a.restoredAt,by:actor.username||'admin'});d._revision=(d._revision||0)+1;return d;
}
export function publicArchive(a){const copy=clone(a);delete copy.credentials;const strip=value=>{if(!value||typeof value!=='object')return;for(const key of Object.keys(value)){if(['password','passwordHash','_auth'].includes(key))delete value[key];else strip(value[key]);}};strip(copy);return copy;}

export function archiveReferencesFile(a,id){const walk=v=>{if(!v||typeof v!=='object')return false;if(v.fileId===id||v.id===id&&typeof v.name==='string'&&typeof v.type==='string')return true;return Object.values(v).some(walk);};return walk(a.student)||walk(a.records);}

export function prepareArchiveDeletion(d,actor,{archiveId,confirmSbd}={}){
 director(actor);const a=(d.archivedStudents||[]).find(a=>a.id===archiveId&&!a.restoredAt);
 if(!a)throw Error('Hồ sơ không còn trong kho bỏ học.');
 if(String(confirmSbd)!==String(a.student.sbd))throw Error('Nhập đúng SBD để xác nhận xóa vĩnh viễn.');
 a.deletingAt ||= new Date().toISOString();d._revision=(d._revision||0)+1;return d;
}
export function archiveDeletionFiles(d,archiveId){
 const a=d.archivedStudents.find(a=>a.id===archiveId&&a.deletingAt);if(!a)throw Error('Chưa xác nhận xóa hồ sơ.');
 const same=x=>x.classId===a.classId&&x.student.sbd===a.student.sbd;
 const targets=d.archivedStudents.filter(same),remaining={...d,archivedStudents:d.archivedStudents.filter(x=>!same(x))};
 const ids=new Set();const walk=v=>{if(!v||typeof v!=='object')return;if(typeof v.fileId==='string')ids.add(v.fileId);if(typeof v.id==='string'&&typeof v.name==='string'&&typeof v.type==='string')ids.add(v.id);Object.values(v).forEach(walk);};targets.forEach(x=>{walk(x.student);walk(x.records);});
 const references=(v,id)=>v&&typeof v==='object'&&(v.fileId===id||v.id===id&&typeof v.name==='string'&&typeof v.type==='string'||Object.values(v).some(x=>references(x,id)));
 return [...ids].filter(id=>!references(remaining,id));
}
export function finishArchiveDeletion(d,actor,{archiveId}={}){
 director(actor);const a=d.archivedStudents.find(a=>a.id===archiveId&&a.deletingAt);if(!a)throw Error('Chưa xác nhận xóa hồ sơ.');
 d.archivedStudents=d.archivedStudents.filter(x=>!(x.classId===a.classId&&x.student.sbd===a.student.sbd));d._revision=(d._revision||0)+1;return d;
}
