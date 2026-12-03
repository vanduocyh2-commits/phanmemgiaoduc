(()=>{
'use strict';
const api='/api/tuition/publications';
let publicationData=null;
let busy=false;
const el=id=>document.getElementById(id);
const getFilters=()=>({
 month:el('tuition-publish-month')?.value?.trim()||el('admin-fee-month')?.value?.trim()||'',
 classValue:el('tuition-publish-class')?.value?.trim()||el('admin-fee-class')?.value?.trim()||''
});
const findClass=value=>(publicationData?.classes||[]).find(item=>item.className===value||item.classId===value);
const monthRow=(item,month)=>(item?.months||[]).find(row=>row.month===month);
function render(){
 const slot=el('tuition-publish-inline-action');
 if(!slot||!publicationData)return;
 const classSelect=el('tuition-publish-class'),monthSelect=el('tuition-publish-month');
 const classFilter=el('admin-fee-class'),monthFilter=el('admin-fee-month');
 if(classSelect){
  const previous=classSelect.value||classFilter?.value||'';
  classSelect.innerHTML='<option value="">— Chọn lớp —</option>'+(publicationData.classes||[]).map(item=>'<option value="'+String(item.classId).replace(/["&<>]/g,'')+'">'+String(item.className).replace(/[&<>]/g,'')+'</option>').join('');
  classSelect.value=(publicationData.classes||[]).some(item=>item.classId===previous)?previous:(publicationData.classes||[]).some(item=>item.className===previous)?findClass(previous)?.classId||'':'';
 }
 if(monthSelect&&monthFilter){
  const previous=monthSelect.value||monthFilter.value||'';
  monthSelect.innerHTML=[...monthFilter.options].map(option=>'<option value="'+option.value.replace(/["&<>]/g,'')+'">'+option.textContent+'</option>').join('');
  monthSelect.value=[...monthSelect.options].some(option=>option.value===previous)?previous:monthFilter.value;
 }
 const {month,classValue}=getFilters(),selected=findClass(classValue),record=monthRow(selected,month);
 const status=el('tuition-publish-status');
 if(status){
  status.textContent=record?.published?'Đã công bố':'Chưa công bố';
  status.className=record?.published?'tuition-publish-status is-published':'tuition-publish-status is-unpublished';
 }
 const history=el('tuition-publication-history-items');
 if(history){
  const rows=(publicationData.classes||[]).flatMap(item=>(item.months||[]).filter(row=>row.published).map(row=>({className:item.className,...row}))).sort((a,b)=>String(b.publishedAt||'').localeCompare(String(a.publishedAt||''))).slice(0,30);
  history.innerHTML=rows.length?'<div class="overflow-x-auto"><table class="w-full text-left" style="min-width:560px;border-collapse:collapse"><thead><tr><th class="p-2">Thời gian</th><th class="p-2">Lớp</th><th class="p-2">Tháng học phí</th><th class="p-2">Trạng thái</th></tr></thead><tbody>'+rows.map(row=>'<tr style="border-top:1px solid #e2e8f0"><td class="p-2">'+(row.publishedAt?new Date(row.publishedAt).toLocaleString('vi-VN'):'—')+'</td><td class="p-2">'+String(row.className).replace(/[&<>]/g,'')+'</td><td class="p-2">'+String(row.month).replace(/[&<>]/g,'')+'</td><td class="p-2"><span class="tuition-publish-status is-published">Đã công bố</span></td></tr>').join('')+'</tbody></table></div>':'<p class="text-xs text-slate-500">Chưa có lớp nào được công bố học phí.</p>';
 }
}
function syncFilters(){
 const {month,classValue}=getFilters(),selected=findClass(classValue);
 const monthFilter=el('admin-fee-month'),classFilter=el('admin-fee-class');
 if(monthFilter&&month&&monthFilter.value!==month){monthFilter.value=month;window.app?.changeFinanceFilter?.();}
 if(classFilter&&selected&&classFilter.value!==selected.className){classFilter.value=selected.className;window.app?.changeFinanceFilter?.();}
 render();
}
async function loadData(){
 const slot=el('tuition-publish-inline-action');
 if(!slot)return;
 const response=await fetch(api,{credentials:'same-origin',cache:'no-store'});
 if(!response.ok){const detail=await response.json().catch(()=>({}));throw new Error(detail.error||'Không tải được dữ liệu công bố học phí.');}
 publicationData=await response.json();
 if(el('tuition-publish-class')&&!el('tuition-publish-class').dataset.bound){
  el('tuition-publish-class').addEventListener('change',syncFilters);
  el('tuition-publish-month')?.addEventListener('change',syncFilters);
  el('admin-fee-class')?.addEventListener('change',render);
  el('admin-fee-month')?.addEventListener('change',render);
  el('tuition-publish-class').dataset.bound='1';
 }
 if(slot.dataset.handlerAttached!=='1'){slot.addEventListener('click',publish);slot.dataset.handlerAttached='1';}
 render();
}
async function publish(){
 if(busy)return;
 const {month,classValue}=getFilters(),selectedClass=findClass(classValue);
 if(!month||!classValue||!selectedClass||classValue==='ALL'){alert('Vui lòng chọn tháng và một lớp cụ thể để công bố học phí.');return;}
 if(!/^Tháng\s+\d{1,2}\/\d{4}$/.test(month)){alert('Tháng đang chọn không đúng định dạng.');return;}
 if(monthRow(selectedClass,month)?.published){alert('Lớp này đã được công bố học phí trong tháng đang chọn.');return;}
 if(!confirm('Xác nhận duyệt và công bố học phí '+month+' cho lớp '+selectedClass.className+'?'))return;
 const button=el('tuition-publish-inline-action');if(!button)return;
 busy=true;button.disabled=true;
 try{
  const response=await fetch(api,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({classId:selectedClass.classId,month})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'Không thể công bố học phí.');
  publicationData=result;
  render();
  alert('Đã công bố học phí '+month+' cho lớp '+selectedClass.className+'.');
 }catch(error){alert(error.message||'Có lỗi khi công bố học phí.');}
 finally{busy=false;button.disabled=false;}
}
const observedRoots=new WeakSet();
function cleanFloatingPanels(root){
 if(!root)return;
 const elements=root.querySelectorAll?Array.from(root.querySelectorAll('*')):[];
 for(const node of elements){
  const label=String(node.textContent||'').replace(/\\s+/g,' ').trim();
  if(!label.includes('Duyệt công bố học phí')||!label.includes('Chỉ quản lí trung tâm có quyền'))continue;
  if(node.id==='tuition-publish-panel'||node.closest?.('#tuition-publish-panel'))continue;
  let current=node,overlay=null;
  while(current&&current!==root&&current!==document.body){
   if(current.nodeType===1){
    const view=current.ownerDocument?.defaultView;
    const style=view?.getComputedStyle?.(current);
    const rect=current.getBoundingClientRect?.();
    const smallEnough=!rect||(rect.width<=760&&rect.height<=520);
    if(style&&['fixed','absolute'].includes(style.position)&&smallEnough){overlay=current;break;}
   }
   current=current.parentElement;
  }
  if(overlay&&overlay.id!=='tuition-publish-panel'&&!overlay.closest?.('#tuition-publish-panel'))overlay.remove();
 }
 for(const node of elements){
  if(node.shadowRoot)observeRoot(node.shadowRoot);
  if(node.tagName==='IFRAME'){
   try{if(node.contentDocument)observeRoot(node.contentDocument);}catch{}
  }
 }
}
function observeRoot(root){
 if(!root||observedRoots.has(root))return;
 observedRoots.add(root);
 cleanFloatingPanels(root);
 const observer=new MutationObserver(records=>{
  for(const record of records){
   for(const node of record.addedNodes){
    if(node.nodeType!==1)continue;
    if(node.shadowRoot)observeRoot(node.shadowRoot);
    if(node.tagName==='IFRAME'){try{if(node.contentDocument)observeRoot(node.contentDocument);}catch{}}
    if(node.querySelectorAll)cleanFloatingPanels(node);
    if(node.nodeType===1){
     const text=String(node.textContent||'');
     if(text.includes('Duyệt công bố học phí')&&text.includes('Chỉ quản lí trung tâm có quyền'))cleanFloatingPanels(node.parentNode||root);
    }
   }
  }
 });
 observer.observe(root,{childList:true,subtree:true});
}
function removeLegacyFloatingPanel(){
 observeRoot(document);
 const originalAttach=Element.prototype.attachShadow;
 if(!originalAttach.__tuitionCleanup){
  const wrapped=function(init){
   const shadow=originalAttach.call(this,init);
   observeRoot(shadow);
   return shadow;
  };
  Object.defineProperty(wrapped,'__tuitionCleanup',{value:true});
  Element.prototype.attachShadow=wrapped;
 }
}
function init(){
 removeLegacyFloatingPanel();
 loadData().catch(error=>{
  console.error('Tuition publication UI:',error);
  const select=el('tuition-publish-class');
  if(select)select.innerHTML='<option value="">Không tải được danh sách lớp — tải lại trang</option>';
  const history=el('tuition-publication-history-items');
  if(history)history.textContent=error.message||'Không tải được lịch sử công bố.';
 });
 const observer=new MutationObserver(()=>{
  removeLegacyFloatingPanel();
  const slot=el('tuition-publish-inline-action');
  if(slot&&slot.dataset.handlerAttached!=='1')loadData().catch(error=>console.error('Tuition publication UI:',error));
 });
 observer.observe(document.documentElement,{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();