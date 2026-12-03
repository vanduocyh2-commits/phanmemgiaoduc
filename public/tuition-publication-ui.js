(()=> {
'use strict';
const api='/api/tuition/publications';
let publicationData=null;
let busy=false;
const getFilters=()=>({
 month:document.getElementById('admin-fee-month')?.value?.trim()||'',
 classValue:document.getElementById('admin-fee-class')?.value?.trim()||''
});
const findClass=value=>(publicationData?.classes||[]).find(item=>item.className===value||item.classId===value);
async function loadData(){
 const slot=document.getElementById('tuition-publish-widget');
 if(!slot)return;
 const session=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'});
 if(!session.ok){slot.replaceChildren();slot.dataset.ready='0';return;}
 const identity=await session.json();
 if(identity.member?.role!=='admin'){slot.replaceChildren();slot.dataset.ready='0';return;}
 const response=await fetch(api,{credentials:'same-origin',cache:'no-store'});
 if(!response.ok){slot.replaceChildren();slot.dataset.ready='0';return;}
 publicationData=await response.json();
 slot.innerHTML='<button id="tuition-publish" type="button" class="ts-btn" style="background:#166534;color:#fff;border:0;border-radius:9px;padding:9px 13px;font-size:12px;font-weight:800;white-space:nowrap">Duyệt và công bố học phí</button>';
 slot.className='';
 slot.style.cssText='display:inline-flex;position:static;inset:auto;z-index:auto;width:auto;max-width:100%;flex:0 0 auto;margin:0;vertical-align:middle;float:none;';
 slot.dataset.ready='1';
 slot.querySelector('#tuition-publish').addEventListener('click',publish);
}
async function publish(){
 if(busy)return;
 const {month,classValue}=getFilters();
 const selectedClass=findClass(classValue);
 if(!month||!classValue||!selectedClass||classValue==='ALL'){
  alert('Vui lòng chọn tháng và một lớp cụ thể trong bộ lọc của Sổ Tiền Học Theo Tháng.');
  return;
 }
 if(!/^Tháng\\s+\\d{1,2}\\/\\d{4}$/.test(month)){
  alert('Tháng đang chọn không đúng định dạng.');
  return;
 }
 if(!confirm('Xác nhận duyệt và công bố học phí '+month+' cho lớp '+selectedClass.className+'?'))return;
 const button=document.querySelector('#tuition-publish');
 if(!button)return;
 busy=true;button.disabled=true;button.style.opacity='.65';
 try{
  const response=await fetch(api,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:selectedClass.classId,month})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'Không thể công bố học phí.');
  alert('Đã công bố học phí '+month+' cho lớp '+selectedClass.className+'.');
  const fresh=await fetch(api,{credentials:'same-origin',cache:'no-store'});
  if(fresh.ok)publicationData=await fresh.json();
 }catch(error){alert(error.message||'Có lỗi khi công bố học phí.');}
 finally{busy=false;button.disabled=false;button.style.opacity='1';}
}
function init(){
 loadData().catch(()=>{});
 const observer=new MutationObserver(()=>{
  const slot=document.getElementById('tuition-publish-widget');
  if(slot&&slot.dataset.ready!=='1')loadData().catch(()=>{});
 });
 observer.observe(document.documentElement,{childList:true,subtree:true});
}
window.addEventListener('load',init,{once:true});
})();