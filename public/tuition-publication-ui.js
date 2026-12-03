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
 const month='Tháng '+(new Date().getMonth()+1)+'/'+new Date().getFullYear();
 slot.innerHTML='<section style="display:flex;flex-wrap:wrap;align-items:end;gap:8px;padding:9px 11px;border:1px solid #bfdbfe;border-radius:10px;background:#eff6ff;color:#172554;max-width:100%"><div style="font-size:12px;font-weight:800;width:100%">Duyệt công bố học phí</div><label style="font-size:11px;font-weight:700">Lớp<select id="tuition-class" style="display:block;max-width:180px;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;background:#fff">'+data.classes.map(c=>'<option value="'+esc(c.classId)+'">'+esc(c.className)+'</option>').join('')+'</select></label><label style="font-size:11px;font-weight:700">Tháng<input id="tuition-month" value="'+month+'" placeholder="Tháng 11/2026" style="display:block;width:125px;padding:7px;border:1px solid #cbd5e1;border-radius:7px;background:#fff"></label><button id="tuition-publish" type="button" style="padding:8px 12px;background:#166534;color:white;border:0;border-radius:8px;font-size:12px;font-weight:800">Duyệt và công bố</button><span id="tuition-status" role="status" style="font-size:11px;color:#475569"></span></section>';
 slot.className='';for(const [k,v] of Object.entries({display:'block',position:'static',inset:'auto',zIndex:'auto',width:'100%',maxWidth:'100%',flex:'0 0 100%',margin:'10px 0 14px',order:'0',float:'none'}))slot.style.setProperty(k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),v,'important');
 const publishSection=slot.querySelector('section');if(publishSection){for(const [k,v] of Object.entries({display:'flex',position:'static',inset:'auto',zIndex:'auto',width:'100%',maxWidth:'100%',boxSizing:'border-box',boxShadow:'none',float:'none'}))publishSection.style.setProperty(k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),v,'important');}
 slot.dataset.ready='1';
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