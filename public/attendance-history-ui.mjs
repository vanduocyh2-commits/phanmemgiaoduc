// Attendance history is scoped to the active class and exact date/session pair.
const days=['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'];
export function attendanceDayLabel(value){
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value)))return '';
 const date=new Date(value+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return '';
 const [year,month,day]=value.split('-');return days[date.getUTCDay()]+', '+day+'/'+month+'/'+year;
}
const doc=globalThis.document,mounts=new WeakMap();
const element=(tag,value,cls)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e;};
const option=(label,value)=>{const e=element('option',label);e.value=value;return e;};
export async function mountAttendanceHistory(){
 if(!doc)return;
 const date=doc.getElementById('teacher-attendance-date'),session=doc.getElementById('teacher-attendance-session');
 const rosterClassSelect=doc.getElementById('ts-class'),gradingClassSelect=doc.getElementById('tch-class');
 const classSelect=rosterClassSelect?.value?rosterClassSelect:gradingClassSelect;
 const select=doc.getElementById('teacher-attendance-history');
 if(!date||!session||!select||!classSelect?.value)return;
 const classValue=classSelect.value,classIdMode=classSelect.id==='ts-class';
 const classKey=(classIdMode?'id:':'name:')+classValue,prior=mounts.get(date);
 if(prior?.classKey===classKey){prior.sync();return;}
 if(prior)prior.root.remove();
 const root=element('div',undefined,'ts-row'),button=element('button','Điểm danh lại','ts-btn ts-secondary'),hint=element('p','','ts-help');
 root.id='teacher-attendance-history-actions';root.style.cssText='align-items:center;gap:12px;flex-wrap:wrap;margin:8px 0';
 button.type='button';button.id='teacher-attendance-reopen';hint.id='teacher-attendance-day-label';hint.style.cssText='flex-basis:100%;margin:0';hint.setAttribute('role','status');
 root.append(button,hint);date.closest('.ts-row')?.after(root);
 let data=null,loading=true,error='',renderedMonth='';
 const selectedRow=()=>data?.sessions.find(row=>row.date+'|'+String(row.session||'1')===select.value)||null;
 const renderOptions=month=>{
  if(loading||!data||renderedMonth===month)return;
  const rows=data.sessions.filter(row=>String(row.date||'').slice(0,7)===month);
  select.replaceChildren(option(rows.length?'Chọn ngày và buổi đã lưu':'Chưa có điểm danh đã lưu trong tháng này',''));
  for(const row of rows){
   const attended=(Number(row.present)||0)+(Number(row.late)||0)+(Number(row.makeup)||0);
   const label='Buổi học thứ '+row.lessonNo+' · '+attendanceDayLabel(row.date)+' · Buổi '+String(row.session||'1')+' · '+attended+'/'+row.total+' đã học'+(row.absent?' · '+row.absent+' vắng':'')+(row.late?' · '+row.late+' muộn':'')+(row.makeup?' · '+row.makeup+' học bù':'')+(row.locked?' · ĐÃ KHÓA':'');
   select.append(option(label,row.date+'|'+String(row.session||'1')));
  }
  renderedMonth=month;
 };
 const sync=()=>{
  const month=String(date.value||'').slice(0,7),rows=(data?.sessions||[]).filter(row=>String(row.date||'').slice(0,7)===month);
  const current=date.value+'|'+String(session.value||'1');
  renderOptions(month);
  if(!loading&&data)select.value=rows.some(row=>row.date+'|'+String(row.session||'1')===current)?current:'';
  const row=selectedRow(),off=loading||date.disabled||!row;
  button.disabled=off||row?.locked===true;
  const weekday=attendanceDayLabel(date.value),weekdayName=weekday.split(',')[0];
  const slots=(data?.schedule||[]).filter(item=>item.day===weekdayName).sort((a,b)=>String(a.time).localeCompare(String(b.time)));
  let caption=error||(loading?'Đang tải lịch sử điểm danh…':'');
  if(data){
   caption=(row?'Buổi học thứ '+row.lessonNo+' · Buổi '+String(row.session||'1')+' · ':'')+weekday+
    (slots.length?' · Lịch học: '+slots.map(item=>[item.time,item.subject,item.room?'Phòng '+item.room:''].filter(Boolean).join(' · ')).join('; '):'')+
    (row?(row.locked?' · Buổi này đã khóa, cần mở khóa trước khi sửa.':' · Có thể chọn học sinh và lưu lại để cập nhật điểm danh.'):' · Ngày/buổi này chưa có dữ liệu điểm danh đã lưu.');
  }
  if(hint.textContent!==caption)hint.textContent=caption;
 };
 mounts.set(date,{classKey,root,sync});
 const reopen=()=>{if(loading||date.disabled)return;const row=selectedRow();if(!row||row.locked)return;date.value=row.date;session.value=String(row.session||'1');doc.defaultView.app?.changeAttendanceSession();};
 select.onchange=()=>{const row=selectedRow();if(!row)return;if(row.locked){date.value=row.date;session.value=String(row.session||'1');doc.defaultView.app?.changeAttendanceSession();return;}reopen();};
 button.onclick=reopen;
 select.disabled=true;button.disabled=true;select.replaceChildren(option('Đang tải lịch sử điểm danh…',''));sync();
 try{
  const query=classIdMode?'classId='+encodeURIComponent(classValue):'className='+encodeURIComponent(classValue);
  const response=await fetch('/api/attendance/history?'+query,{credentials:'same-origin',cache:'no-store'}),result=await response.json();
  if(!response.ok)throw Error(result.error||'Không tải được lịch sử điểm danh.');
  if(!date.isConnected||classSelect.value!==classValue||mounts.get(date)?.root!==root)return;
  data=result;
 }catch(e){if(!date.isConnected)return;error=e.message;}
 finally{
  loading=false;
  if(date.isConnected&&mounts.get(date)?.root===root){select.disabled=false;sync();}
 }
 date.addEventListener('change',sync);session.addEventListener('change',sync);classSelect.addEventListener('change',()=>{void mountAttendanceHistory();},{once:true});
}
if(doc){
 let queued=false;const refresh=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;void mountAttendanceHistory();});};
 const Observer=doc.defaultView?.MutationObserver;
 if(Observer)new Observer(refresh).observe(doc.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
}
