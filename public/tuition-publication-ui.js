(()=>{
const api='/api/tuition/publications';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function refresh(){
 const slot=document.getElementById('tuition-publish-widget');
 const session=await fetch('/api/session',{credentials:'same-origin'});
 if(!session.ok){if(slot){slot.innerHTML='';slot.dataset.ready='0';}return;}
 const identity=await session.json();
 if(identity.member?.role!=='admin'){if(slot){slot.innerHTML='';slot.dataset.ready='0';}return;}
 const res=await fetch(api,{credentials:'same-origin',cache:'no-store'});
 if(!res.ok){if(slot){slot.innerHTML='';slot.dataset.ready='0';}return;}
 const data=await res.json();
 if(!slot)return;
 const monthSelect=document.getElementById('admin-fee-month'),classSelect=document.getElementById('admin-fee-class');
 const selectedMonth=()=>monthSelect?.value?.trim()||'';
 const selectedClass=()=>classSelect?.value?.trim()||'';
 slot.innerHTML='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><button id="tuition-publish" type="button" style="padding:9px 13px;background:#166534;color:#fff;border:0;border-radius:9px;font-size:12px;font-weight:800;white-space:nowrap">Duyệt và công bố học phí</button><span id="tuition-status" role="status" style="font-size:11px;color:#475569"></span></div>';
 slot.className='';slot.style.cssText='display:inline-flex;position:static;inset:auto;z-index:auto;width:auto;max-width:100%;flex:0 0 auto;margin:0;vertical-align:middle;float:none;';
 slot.dataset.ready='1';
 const statusEl=slot.querySelector('#tuition-status'),publishButton=slot.querySelector('#tuition-publish');
 const selectedRecord=()=>{const name=selectedClass();return data.classes.find(x=>x.className===name||x.classId===name);};
 const status=()=>{const m=selectedMonth(),row=selectedRecord()?.months.find(x=>x.month===m);statusEl.textContent=!m||!selectedClass()?'Chọn tháng và lớp':selectedClass()==='ALL'?'Hãy chọn một lớp cụ thể':row?.published?'Đã công bố · '+m:row?'Cần duyệt lại · '+m:'Chưa công bố · '+m;publishButton.disabled=!m||!selectedRecord()||selectedClass()==='ALL';publishButton.style.opacity=publishButton.disabled?'.55':'1';publishButton.title='Công bố học phí cho '+(selectedClass()||'lớp')+' · '+(m||'tháng');};
 document.addEventListener('change',e=>{if(e.target?.id==='admin-fee-month'||e.target?.id==='admin-fee-class')status();});
 status();
 publishButton.addEventListener('click',async()=>{
  const m=selectedMonth(),record=selectedRecord();
  if(!record||!m||selectedClass()==='ALL')return alert('Vui lòng chọn một lớp cụ thể và tháng cần công bố ở bộ lọc phía trên.');
  if(!/^Tháng\\s+\\d{1,2}\\/\\d{4}$/.test(m))return alert('Tháng đang chọn không đúng định dạng.');
  if(!confirm('Xác nhận duyệt và công bố học phí '+m+' cho lớp '+record.className+'?'))return;
  publishButton.disabled=true;publishButton.textContent='Đang công bố…';
  try{const response=await fetch(api,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:record.classId,month:m})});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Không thể công bố học phí');alert('Đã công bố học phí '+m+' cho lớp '+record.className+'.');await refresh();}
  catch(error){alert(error.message);publishButton.textContent='Duyệt và công bố học phí';publishButton.disabled=false;}
 });

 const classSelect=slot.querySelector('#tuition-class'),monthInput=slot.querySelector('#tuition-month'),statusEl=slot.querySelector('#tuition-status'),publishButton=slot.querySelector('#tuition-publish');
 const status=()=>{const selected=data.classes.find(c=>c.classId===classSelect.value),m=monthInput.value.trim(),row=selected?.months.find(x=>x.month===m);statusEl.textContent=row?.published?'Đã công bố':row?'Cần duyệt lại':'Chưa công bố';};
 classSelect.addEventListener('change',status);monthInput.addEventListener('input',status);status();
 publishButton.addEventListener('click',async()=>{
  const classId=classSelect.value,m=monthInput.value.trim();
  if(!classId)return alert('Chọn lớp cần công bố.');
  if(!/^Tháng\s+\d{1,2}\/\d{4}$/.test(m))return alert('Nhập tháng theo dạng Tháng 11/2026.');
  if(!confirm('Xác nhận công bố học phí '+m+' cho lớp đã chọn?'))return;
  publishButton.disabled=true;publishButton.textContent='Đang công bố…';
  try{const response=await fetch(api,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId,month:m})});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Không thể công bố học phí');alert('Đã công bố học phí cho lớp đã chọn. Học sinh và phụ huynh có thể xem tháng này sau khi tải lại cổng.');await refresh();}
  catch(error){alert(error.message);publishButton.disabled=false;publishButton.textContent='Duyệt và công bố';}
 });
}
window.addEventListener('load',()=>{refresh().catch(()=>{});const observer=new MutationObserver(()=>{const slot=document.getElementById('tuition-publish-widget');if(slot&&slot.dataset.ready!=='1')refresh().catch(()=>{});});observer.observe(document.documentElement,{childList:true,subtree:true});document.addEventListener('click',e=>{if(e.target.closest('button')&&/đăng nhập|login/i.test(e.target.textContent||''))setTimeout(()=>refresh().catch(()=>{}),1500)})});
})();