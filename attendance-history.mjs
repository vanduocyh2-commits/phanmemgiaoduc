export function attendanceReason(row){const value=String(row?.absenceType||row?.leaveType||'').trim().toLowerCase();if(row?.excused===true||['excused','có phép','co_phep'].includes(value))return 'excused';if(row?.excused===false||['unexcused','không phép','khong_phep'].includes(value))return 'unexcused';return 'unclassified';}
export function summarizeAttendance(records=[]){const latest=new Map();for(const row of records){if(!validDate(row?.date))continue;const key=attendanceKey(row),old=latest.get(key);if(!old||String(row.updatedAt||'')>=String(old.updatedAt||''))latest.set(key,row);}const rows=[...latest.values()],absent=rows.filter(r=>r.status==='Vắng'&&r.makeup!==true);return {attended:rows.filter(r=>r.status==='Có mặt'||r.status==='Muộn'||r.status==='Vắng'&&r.makeup===true).length,present:rows.filter(r=>r.status==='Có mặt').length,absent:absent.length,excused:absent.filter(r=>attendanceReason(r)==='excused').length,unexcused:absent.filter(r=>attendanceReason(r)==='unexcused').length,unclassified:absent.filter(r=>attendanceReason(r)==='unclassified').length,late:rows.filter(r=>r.status==='Muộn').length,makeup:rows.filter(r=>r.status==='Vắng'&&r.makeup===true).length,marked:rows.length};}
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;};
const validSession=value=>['1','2','3'].includes(String(value||'1'));
const attendanceKey=row=>String(row.date)+'|'+String(row.session||'1');
export function recordAttendanceSession(d,c,date,session,actor,rosterStudents=c.students){
 const sessionKey=String(session||'1');if(!validSession(sessionKey))throw Error('Buổi điểm danh không hợp lệ.');
 const roster=Array.isArray(rosterStudents)?rosterStudents:c.students;
 const rows=roster.map(s=>(s.attendanceRecords||[]).filter(r=>r.date===date&&String(r.session||'1')===sessionKey).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0]).filter(Boolean);
 d._attendanceSessions=d._attendanceSessions||{};
 const key=JSON.stringify([c.id,date,sessionKey]),previous=d._attendanceSessions[key]||{};d._attendanceSessions[key]={...previous,classId:c.id,date,session:sessionKey,total:roster.length,marked:rows.length,present:rows.filter(r=>r.status==='Có mặt').length,absent:rows.filter(r=>r.status==='Vắng'&&r.makeup!==true).length,excused:rows.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='excused').length,unexcused:rows.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='unexcused').length,unclassified:rows.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='unclassified').length,late:rows.filter(r=>r.status==='Muộn').length,makeup:rows.filter(r=>r.status==='Vắng'&&r.makeup===true).length,savedAt:new Date().toISOString(),savedBy:actor.username||''};
}
export function setAttendanceLock(d,actor,allowedClassIds,{classId,date,session,locked}={}){
 if(!actor||!['admin','teacher'].includes(actor.role)||!allowedClassIds.includes(classId))throw Error('Không có quyền khóa điểm danh lớp này.');
 const sessionKey=String(session||'1');if(!validDate(date)||!validSession(sessionKey)||typeof locked!=='boolean')throw Error('Ngày hoặc buổi hoặc trạng thái khóa điểm danh không hợp lệ.');
 const c=(d.classes||[]).find(row=>row.id===classId);if(!c)throw Error('Không tìm thấy lớp điểm danh.');
 const key=JSON.stringify([classId,date,sessionKey]);d._attendanceSessions=d._attendanceSessions||{};
 let saved=d._attendanceSessions[key];
 if(!saved){
  if(!c.students.some(s=>(s.attendanceRecords||[]).some(r=>r.date===date&&String(r.session||'1')===sessionKey)))throw Error('Chưa có điểm danh được lưu cho buổi này.');
  recordAttendanceSession(d,c,date,sessionKey,actor);saved=d._attendanceSessions[key];
 }
 const now=new Date().toISOString();saved.locked=locked;saved.lockUpdatedAt=now;saved.lockHistory=Array.isArray(saved.lockHistory)?saved.lockHistory:[];saved.lockHistory.push({action:locked?'locked':'unlocked',by:actor.username||'',role:actor.role,at:now});
 if(locked){saved.lockedAt=now;saved.lockedBy=actor.username||'';delete saved.unlockedAt;delete saved.unlockedBy;}
 else{saved.unlockedAt=now;saved.unlockedBy=actor.username||'';}
 d._revision=(d._revision||0)+1;return {classId,date,session:sessionKey,locked,savedAt:saved.savedAt||'',lockedAt:saved.lockedAt||'',lockedBy:saved.lockedBy||'',unlockedAt:saved.unlockedAt||'',unlockedBy:saved.unlockedBy||'',lockHistory:saved.lockHistory};
}
function archivedAttendanceActiveOnDate(archive,student,date){
 const enrolled=String(student?.enrolledAt||student?.admissionDate||student?.admittedAt||student?.joinedAt||'').slice(0,10);
 if(/^\d{4}-\d{2}-\d{2}$/.test(enrolled)&&enrolled>date)return false;
 const events=[];
 if(Array.isArray(archive.statusHistory)&&archive.statusHistory.length){
  for(const event of archive.statusHistory)if(['active','inactive'].includes(event?.status)&&/^\d{4}-\d{2}-\d{2}$/.test(String(event.effectiveDate||'')))events.push({status:event.status,date:event.effectiveDate,at:event.recordedAt||''});
 }else{
  const leave=String(archive.leaveEffectiveDate||archive.archivedAt||'').slice(0,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(leave))events.push({status:'inactive',date:leave,at:archive.archivedAt||''});
  const restored=String(archive.restoreEffectiveDate||archive.restoredAt||'').slice(0,10);
  if(archive.restoredAt&&/^\d{4}-\d{2}-\d{2}$/.test(restored))events.push({status:'active',date:restored,at:archive.restoredAt||''});
 }
 if(!events.length)return false;
 events.sort((x,y)=>x.date.localeCompare(y.date)||String(x.at).localeCompare(String(y.at)));
 let active=true;for(const event of events)if(event.date<=date)active=event.status==='active';
 return active;
}
function archivedAttendanceRosterCount(d,c,date){
 const bySbd=new Map();
 for(const archive of (d.archivedStudents||[]))if(archive.classId===c.id&&!archive.restoredAt&&archive.student?.sbd){
  const sbd=String(archive.student.sbd);if((c.students||[]).some(student=>String(student.sbd)===sbd))continue;
  const previous=bySbd.get(sbd);if(!previous||String(archive.archivedAt||'')>=String(previous.archivedAt||''))bySbd.set(sbd,archive);
 }
 let count=0;for(const archive of bySbd.values())if(archivedAttendanceActiveOnDate(archive,archive.student,date))count++;
 return count;
}
export function attendanceHistory(d,actor,allowedClassIds,{classId,className}={}){
 if(!actor||!['admin','teacher'].includes(actor.role))throw Error('Chỉ giáo viên hoặc quản trị được xem lịch sử điểm danh.');
 const classes=(d.classes||[]).filter(c=>allowedClassIds.includes(c.id)&&(classId?c.id===classId:typeof className==='string'&&c.name===className));
 if(classes.length!==1)throw Error('Chọn đúng lớp được phân công để xem lịch sử điểm danh.');
 const c=classes[0],days=new Map(),pupils=new Map();
 for(const saved of Object.values(d._attendanceSessions||{}))if(saved.classId===c.id&&validDate(saved.date)){const id=String(saved.date)+'|'+String(saved.session||'1');days.set(id,{classId:c.id,date:saved.date,session:String(saved.session||'1'),savedAt:saved.savedAt||'',savedBy:saved.savedBy||'',locked:saved.locked===true,lockedAt:saved.lockedAt||'',lockedBy:saved.lockedBy||'',unlockedAt:saved.unlockedAt||'',unlockedBy:saved.unlockedBy||'',lockHistory:Array.isArray(saved.lockHistory)?saved.lockHistory.map(event=>({action:event.action,by:event.by||'',role:event.role||'',at:event.at||''})):[]});}
 for(const student of c.students)for(const row of student.attendanceRecords||[]){if(!validDate(row.date))continue;const id=attendanceKey(row);if(!pupils.has(id))pupils.set(id,new Map());const records=pupils.get(id),old=records.get(student.sbd);if(!old||String(row.updatedAt||'')>=String(old.updatedAt||''))records.set(student.sbd,row);if(!days.has(id))days.set(id,{classId:c.id,date:row.date,session:String(row.session||'1'),savedAt:row.updatedAt||''});}
 for(const archived of (d.archivedStudents||[]).filter(a=>a.classId===c.id&&!a.restoredAt))for(const row of archived.student?.attendanceRecords||[])if(validDate(row.date)){const id=attendanceKey(row),sbd=String(archived.student?.sbd||'');if(sbd&&archivedAttendanceActiveOnDate(archived,archived.student,row.date)){if(!pupils.has(id))pupils.set(id,new Map());const records=pupils.get(id),old=records.get(sbd);if(!old||String(row.updatedAt||'')>=String(old.updatedAt||''))records.set(sbd,row);}if(!days.has(id))days.set(id,{classId:c.id,date:row.date,session:String(row.session||'1'),savedAt:row.updatedAt||''});}
 const ordered=[...days.values()];
 for(const day of ordered){const id=String(day.date)+'|'+String(day.session||'1'),records=[...(pupils.get(id)?.values()||[])];Object.assign(day,{marked:records.length,total:c.students.length+archivedAttendanceRosterCount(d,c,day.date),present:records.filter(r=>r.status==='Có mặt').length,absent:records.filter(r=>r.status==='Vắng'&&r.makeup!==true).length,excused:records.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='excused').length,unexcused:records.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='unexcused').length,unclassified:records.filter(r=>r.status==='Vắng'&&r.makeup!==true&&attendanceReason(r)==='unclassified').length,late:records.filter(r=>r.status==='Muộn').length,makeup:records.filter(r=>r.status==='Vắng'&&r.makeup===true).length});const times=records.map(r=>r.updatedAt||'').filter(Boolean).sort();if(times.at(-1)>String(day.savedAt||''))day.savedAt=times.at(-1);}
 ordered.sort((a,b)=>a.date.localeCompare(b.date)||Number(a.session)-Number(b.session)||String(a.session).localeCompare(String(b.session)));const lessonCountsByMonth=new Map();for(const row of ordered){const month=String(row.date).slice(0,7),next=(lessonCountsByMonth.get(month)||0)+1;lessonCountsByMonth.set(month,next);row.lessonNo=next;}
 return {classId:c.id,className:c.name,sessions:ordered.sort((a,b)=>b.date.localeCompare(a.date)||Number(a.session)-Number(b.session)||String(a.session).localeCompare(String(b.session))),schedule:(d.timetable||[]).filter(t=>t.classId===c.id).map(t=>({day:t.day,time:t.time,subject:t.subject||'',room:t.room||''}))};
}
