const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('vi-VN').format(Math.max(0,Number(value)||0))+' đ';
const dateLabel=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))return String(value||'');const a=value.split('-');return a[2]+'/'+a[1]+'/'+a[0];};
const monthOptions=data=>{
 const years=[...(data.fees||[]).map(f=>Number(String(f.month).match(/(\d{4})$/)?.[1])),...(data.attendance||[]).map(a=>Number(String(a.effectiveMonth).match(/(\d{4})$/)?.[1]))].filter(Number.isFinite);
 const current=new Date(),min=Math.min(current.getFullYear(),...(years.length?years:[current.getFullYear()])),max=Math.max(current.getFullYear()+1,...years),items=[];
 for(let y=min;y<=max;y++)for(let m=1;m<=12;m++)items.push('Tháng '+m+'/'+y);
 return [...new Set([...items,...(data.fees||[]).map(f=>f.month),...(data.attendance||[]).map(a=>a.effectiveMonth)])];
};
function shell(){
 $('tuition-history-modal')?.remove();
 const modal=document.createElement('div');modal.id='tuition-history-modal';modal.style.cssText='position:fixed;inset:0;z-index:650;background:#0f172a99;display:flex;align-items:center;justify-content:center;padding:12px;';
 const panel=document.createElement('section');panel.id='tuition-history-panel';panel.style.cssText='background:#fff;border-radius:16px;width:min(1180px,100%);max-height:94vh;overflow:auto;padding:18px;box-shadow:0 20px 60px #0f172a55;';
 modal.append(panel);modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});document.body.append(modal);return panel;
}
async function openHistory(classId,sbd){
 const panel=shell();panel.innerHTML='<h3 style="font-weight:800">Đang tải toàn bộ học phí…</h3>';
 try{const query=new URLSearchParams({classId,sbd}),response=await fetch('/api/tuition/student-history?'+query,{credentials:'same-origin',cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error||'Không tải được lịch sử học phí.');renderHistory(panel,data);}
 catch(error){panel.innerHTML='<h3 style="font-weight:800">Không mở được lịch sử học phí</h3><p class="ts-help">'+esc(error.message)+'</p><button class="ts-btn ts-secondary" id="close-tuition-history">Đóng</button>';$('close-tuition-history').onclick=()=>$('tuition-history-modal')?.remove();
 }

}
window.openStudentFeeHistory=(classId,sbd)=>openHistory(classId,sbd);
function renderHistory(panel,data){
 const student=data.student||{},fees=data.fees||[],attendance=data.attendance||[],options=monthOptions(data);
 let feeRows='';
 for(const record of fees){
  const paid=record.paidAmount!==undefined?Number(record.paidAmount)||0:record.status==='Đã đóng'?Math.max(0,(Number(record.amount)||0)-(Number(record.creditApplied)||0)):0;
  const amount=Number(record.amount)||0,remaining=Math.max(0,amount-(Number(record.creditApplied)||0)-paid),calc=record.calculation||{};
  const cells=[record.month,calc.sessions??attendance.filter(a=>a.effectiveMonth===record.month&&a.billable).length,money(calc.tuition||0),money((Number(calc.photo)||0)+(Number(calc.otherFee)||0)),money(amount),money(paid),money(remaining),record.transferredTo?'Chuyển nợ → '+record.transferredTo:record.status||'Chưa đóng'];
  feeRows+='<tr style="border-top:1px solid #e2e8f0">'+cells.map((v,i)=>'<td style="padding:9px;'+([1].includes(i)?'text-align:center;':'')+([2,3,4,5,6].includes(i)?'text-align:right;':'')+'">'+(i===4?'<b>'+esc(v)+'</b>':esc(v))+'</td>').join('')+'<td style="padding:9px"><button class="ts-btn ts-secondary" data-edit-fee-month="'+esc(record.month)+'">Sửa tháng này</button></td></tr>';
 }
 if(!feeRows)feeRows='<tr><td colspan="9" style="padding:14px;text-align:center;color:#64748b">Học sinh chưa có bản ghi học phí theo tháng.</td></tr>';
 let sessionRows='';
 for(const row of attendance){
  const key=row.date+'|'+(row.session||'1'),canMove=row.billable===true;
  sessionRows+='<tr style="border-top:1px solid #e2e8f0"><td style="padding:8px;white-space:nowrap;font-weight:700">Buổi '+esc(row.lessonNo||'—')+' · Ca '+esc(row.session||'1')+'</td><td style="padding:8px;white-space:nowrap">'+dateLabel(row.date)+'</td><td style="padding:8px">'+esc(row.status)+(row.makeup?' · Học bù':'')+'</td><td style="padding:8px;white-space:nowrap">'+esc(row.effectiveMonth)+'</td><td style="padding:8px;min-width:180px"><select class="ts-input" data-target-month="'+esc(key)+'" '+(canMove?'':'disabled')+'>'+options.map(m=>'<option value="'+esc(m)+'" '+(m===row.effectiveMonth?'selected':'')+'>'+esc(m)+'</option>').join('')+'</select></td><td style="padding:8px"><button class="ts-btn ts-secondary" data-move-session="'+esc(key)+'" '+(canMove?'':'disabled')+'>Chuyển tháng</button></td></tr>';
 }
 if(!sessionRows)sessionRows='<tr><td colspan="6" style="padding:14px;text-align:center;color:#64748b">Chưa có lịch sử điểm danh do giáo viên lưu.</td></tr>';
 panel.innerHTML='<div style="display:flex;gap:12px;justify-content:space-between;align-items:flex-start;position:sticky;top:-18px;background:#fff;padding:4px 0 12px;z-index:2;border-bottom:1px solid #e2e8f0"><div><h3 style="font-size:18px;font-weight:900;color:#0f172a">Toàn bộ học phí học sinh</h3><p class="ts-help" style="margin:4px 0">'+esc(student.name)+' · SBD '+esc(student.sbd)+' · Lớp '+esc(data.className)+'</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="ts-btn ts-secondary" id="close-tuition-history">Đóng</button></div></div>'+
 '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:12px"><div style="padding:10px;background:#f8fafc;border-radius:10px"><small>Ngày nhập học</small><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>'+esc(student.enrolledAt||'Dữ liệu cũ chưa lưu ngày nhập học')+'</b><button type="button" class="ts-btn ts-secondary" id="edit-enrollment-date">Sửa ngày nhập học</button></div></div><div style="padding:10px;background:#f8fafc;border-radius:10px"><small>Số tháng có học phí</small><b style="display:block">'+fees.length+'</b></div><div style="padding:10px;background:#f8fafc;border-radius:10px"><small>Số buổi điểm danh</small><b style="display:block">'+attendance.length+'</b></div></div>'+
 '<section style="margin-top:18px;border:1px solid #e2e8f0;border-radius:12px;padding:12px"><h4 style="font-weight:800">Lịch sử học phí theo tháng</h4><p class="ts-help">Xem toàn bộ khoản phải thu, số buổi, tiền đã nộp và còn thiếu. Bấm “Sửa tháng này” để mở công cụ chỉnh công thức của đúng tháng đó.</p><div style="overflow:auto"><table style="width:100%;min-width:850px;border-collapse:collapse;font-size:12px"><thead><tr style="background:#f1f5f9;text-align:left">'+['Tháng','Số buổi','Tiền học','Phô tô + khoản khác','Tổng phải thu','Đã nộp','Còn thiếu','Trạng thái','Thao tác'].map(t=>'<th style="padding:9px">'+t+'</th>').join('')+'</tr></thead><tbody>'+feeRows+'</tbody></table></div></section>'+
 '<section style="margin-top:18px;border:1px solid #e2e8f0;border-radius:12px;padding:12px"><h4 style="font-weight:800">Các buổi điểm danh và tháng đang tính tiền</h4>'+ '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:10px 0"><label style="display:grid;gap:4px;font-weight:700">Tháng nguồn<select id="bulk-attendance-source-month" class="ts-input">'+[...new Set((data.classAttendanceMonths||attendance.filter(a=>a.billable).map(a=>a.effectiveMonth)))].sort((a,b)=>monthOptions(data).indexOf(a)-monthOptions(data).indexOf(b)).map(m=>'<option value="'+esc(m)+'">'+esc(m)+'</option>').join('')+'</select></label><label style="display:grid;gap:4px;font-weight:700">Chuyển sang<select id="bulk-attendance-target-month" class="ts-input">'+options.map(m=>'<option value="'+esc(m)+'" '+(m!==[...new Set((data.classAttendanceMonths||attendance.filter(a=>a.billable).map(a=>a.effectiveMonth)))][0]?'selected':'')+'>'+esc(m)+'</option>').join('')+'</select></label><button type="button" class="ts-btn" id="bulk-move-attendance-month">Chuyển toàn bộ tháng của lớp</button><span class="ts-help" style="flex-basis:100%;margin:0">Chuyển tất cả buổi hợp lệ trong tháng nguồn của toàn bộ học sinh thuộc lớp '+esc(data.className)+'.</span></div>'+'<p class="ts-help">Mặc định mỗi buổi được tính vào đúng tháng trên ngày điểm danh. Chỉ chuyển tháng khi quản trị chủ động chọn; thao tác chỉ ảnh hưởng đúng ngày và ca đã chọn.</p><div style="overflow:auto"><table style="width:100%;min-width:820px;border-collapse:collapse;font-size:12px"><thead><tr style="background:#f1f5f9;text-align:left">'+['Buổi / ca','Ngày học','Điểm danh','Đang tính tháng','Chọn tháng mới','Thao tác'].map(t=>'<th style="padding:9px">'+t+'</th>').join('')+'</tr></thead><tbody>'+sessionRows+'</tbody></table></div></section>'+
 '<p id="tuition-history-status" class="ts-help" role="status" style="margin-top:12px">Việc chuyển tháng chỉ thay đổi cách phân bổ học phí, không sửa ngày điểm danh.</p>';
 $('close-tuition-history').onclick=()=>$('tuition-history-modal')?.remove();
 const editEnrollmentButton=$('edit-enrollment-date');if(editEnrollmentButton)editEnrollmentButton.addEventListener('click',()=>{
  if(!data.student?.sbd||!data.classId)return;
  const current=student.enrolledAt||'',dialog=document.createElement('div');dialog.id='enrollment-date-edit-modal';dialog.style.cssText='position:fixed;inset:0;z-index:680;background:#0f172a88;display:flex;align-items:center;justify-content:center;padding:14px;';
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
  dialog.innerHTML='<section style="background:#fff;border-radius:14px;padding:18px;width:min(440px,100%);box-shadow:0 18px 50px #0f172a44"><h3 style="font-weight:800;font-size:17px">Sửa ngày nhập học</h3><p class="ts-help" style="margin:8px 0 12px">Ngày nhập học phải là ngày học sinh thực tế bắt đầu học. Khi lưu, hệ thống sẽ tính lại các tháng có công thức học phí đã lưu. Ngày/ca điểm danh và lịch sử tiền đã thu được giữ nguyên.</p><label style="display:block;font-weight:700;font-size:13px">Ngày nhập học mới<input id="edit-enrollment-date-value" class="ts-input" type="date" max="'+today+'" value="'+esc(current)+'" style="margin-top:6px"></label><p id="edit-enrollment-date-status" class="ts-help" role="status" style="margin-top:8px"></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button type="button" class="ts-btn ts-secondary" id="cancel-edit-enrollment-date">Hủy</button><button type="button" class="ts-btn" id="save-edit-enrollment-date">Lưu và tính lại học phí</button></div></section>';
  document.body.append(dialog);const close=()=>dialog.remove();$('cancel-edit-enrollment-date').onclick=close;dialog.addEventListener('click',event=>{if(event.target===dialog)close();});$('save-edit-enrollment-date').onclick=async()=>{const button=$('save-edit-enrollment-date'),value=$('edit-enrollment-date-value').value,status=$('edit-enrollment-date-status');if(!value){status.textContent='Chọn ngày nhập học.';return;}if(value===current){status.textContent='Ngày nhập học không thay đổi.';return;}if(!confirm('Đổi ngày nhập học của '+student.name+' từ '+(current||'chưa ghi nhận')+' thành '+value+' và tính lại các tháng học phí? Tiền đã thu và lịch sử điểm danh sẽ được giữ nguyên.'))return;button.disabled=true;status.textContent='Đang lưu ngày nhập học và tính lại học phí…';try{const response=await fetch('/api/tuition/update-enrollment-date',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:data.classId,sbd:student.sbd,enrolledAt:value,expectedRevision:data.revision})}),result=await response.json();if(!response.ok)throw Error(result.error||'Không sửa được ngày nhập học.');dialog.remove();renderHistory(panel,result);const msg=$('tuition-history-status');if(msg)msg.textContent=result.summary?.changed?'Đã đổi ngày nhập học từ '+(result.summary.previousEnrollmentDate||'chưa ghi nhận')+' thành '+result.summary.enrolledAt+'. Đã tính lại '+result.summary.recalculatedMonths.length+' tháng học phí; lịch sử điểm danh và tiền đã thu được giữ nguyên.':'Ngày nhập học không thay đổi.';}catch(error){status.textContent=error.message||'Có lỗi khi lưu ngày nhập học.';button.disabled=false;}};
 });
 panel.querySelectorAll('[data-edit-fee-month]').forEach(button=>button.addEventListener('click',()=>{
  const month=button.dataset.editFeeMonth;$('tuition-history-modal')?.remove();const selector=$('admin-fee-month');if(selector)selector.value=month;
  if(typeof window.app?.editStudentTuition==='function')window.app.editStudentTuition(data.classId,student.sbd);else alert('Không mở được công cụ sửa học phí. Thầy vui lòng tải lại trang.');
 }));

 const bulkButton=$('bulk-move-attendance-month');
 if(bulkButton)bulkButton.addEventListener('click',async()=>{
  const sourceMonth=$('bulk-attendance-source-month')?.value,targetMonth=$('bulk-attendance-target-month')?.value;
  if(!sourceMonth||!targetMonth)return alert('Chọn tháng nguồn và tháng đích.');
  if(sourceMonth===targetMonth)return alert('Tháng nguồn và tháng đích phải khác nhau.');
  const eligible=attendance.filter(row=>row.billable&&row.effectiveMonth===sourceMonth).length;
  if(!eligible)return alert('Lớp không có buổi điểm danh hợp lệ trong tháng nguồn đã chọn.');
  if(!confirm('Chuyển '+eligible+' buổi điểm danh của toàn bộ học sinh lớp '+data.className+' từ '+sourceMonth+' sang '+targetMonth+'? Ngày học, ca, trạng thái điểm danh và học bù được giữ nguyên; học phí các tháng liên quan sẽ được tính lại.'))return;
  bulkButton.disabled=true;const status=$('tuition-history-status');status.textContent='Đang chuyển điểm danh toàn lớp và tính lại học phí…';
  try{
   const response=await fetch('/api/tuition/move-class-attendance-month',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:data.classId,sbd:student.sbd,sourceMonth,targetMonth,expectedRevision:data.revision})}),result=await response.json();
   if(!response.ok)throw Error(result.error||'Không chuyển được điểm danh toàn lớp.');
   renderHistory(panel,result);const msg=$('tuition-history-status');if(msg)msg.textContent='Đã chuyển '+(result.summary?.sessionsChanged||0)+' buổi của '+(result.summary?.studentsChanged||0)+' học sinh từ '+result.summary.from+' sang '+result.summary.to+'; học phí đã được tính lại.';
  }catch(error){status.textContent=error.message||'Có lỗi khi chuyển điểm danh toàn lớp.';bulkButton.disabled=false;}
 });
 panel.querySelectorAll('[data-move-session]').forEach(button=>button.addEventListener('click',async()=>{
  const key=button.dataset.moveSession,parts=key.split('|'),date=parts[0],session=parts[1],selector=panel.querySelector('[data-target-month="'+key.replace(/"/g,'&quot;')+'"]'),targetMonth=selector?.value;
  const row=attendance.find(a=>a.date===date&&String(a.session||'1')===session);if(!row||!targetMonth)return;
  if(targetMonth===row.effectiveMonth)return alert('Buổi này đang được tính ở đúng tháng đã chọn.');
  if(!confirm('Chuyển Buổi '+(row.lessonNo||'')+' · Ca '+session+' ngày '+dateLabel(date)+' từ '+row.effectiveMonth+' sang '+targetMonth+' cho học sinh '+student.name+'?'))return;
  button.disabled=true;const status=$('tuition-history-status');status.textContent='Đang cập nhật và tính lại học phí các tháng liên quan…';
  try{const response=await fetch('/api/tuition/move-attendance-session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:data.classId,sbd:student.sbd,date,session,targetMonth})}),result=await response.json();if(!response.ok)throw Error(result.error||'Không chuyển được buổi học.');renderHistory(panel,result);const msg=$('tuition-history-status');if(msg)msg.textContent=result.summary?.changed?'Đã chuyển buổi sang '+result.summary.to+' và tính lại học phí.':'Buổi đã thuộc tháng được chọn.';}
  catch(error){status.textContent=error.message||'Có lỗi khi chuyển buổi.';button.disabled=false;}
 }));
}
function addHistoryButtons(){
 const tbody=$('admin-finance-tbody');if(!tbody)return;
 // Remove the legacy extra button that used to be appended to the third cell.
 // The single "Xem" button beside the student's name now opens this history view.
 tbody.querySelectorAll('button[data-open-student-fee-history]').forEach(button=>button.remove());
}
function init(){addHistoryButtons();const Observer=window.MutationObserver;if(Observer)new Observer(addHistoryButtons).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
