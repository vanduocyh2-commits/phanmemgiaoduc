(function(){
'use strict';
if(window.__aiQuestionExtractionUI)return;window.__aiQuestionExtractionUI=true;
const subjects=['Toán','Ngữ văn','Tiếng Anh','Vật lý','Hóa học','Sinh học','Lịch sử','Địa lý','GDCD','Tin học','Công nghệ','KHTN','Khác'];
const css='#ai-question-extraction{margin:12px 0;padding:14px;border:1px solid #93c5fd;border-radius:14px;background:#f8fbff;color:#1e293b}#ai-question-extraction .aiqe-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:9px}#ai-question-extraction label{display:grid;gap:5px;font-size:12px;font-weight:700}#ai-question-extraction select,#ai-question-extraction input,#ai-question-extraction textarea{box-sizing:border-box;width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a}#ai-question-extraction textarea{min-height:240px;font:12px/1.5 ui-monospace,monospace}#ai-question-extraction .aiqe-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#ai-question-extraction .aiqe-status{font-size:12px;color:#475569;white-space:pre-wrap;margin-top:8px}';
function node(tag,attrs={},text){const n=document.createElement(tag);Object.entries(attrs).forEach(([k,v])=>{if(k==='class')n.className=v;else n.setAttribute(k,v)});if(text!==undefined)n.textContent=text;return n;}
function mount(){
 const bank=document.getElementById('question-bank-panel');if(!bank||document.getElementById('ai-question-extraction'))return;
 const root=node('section',{id:'ai-question-extraction'});const title=node('h3',{},'✨ AI tách đề thông minh');title.style.margin='0 0 6px';
 root.append(title,node('p',{},'Chọn môn và khối trước khi tải file. AI không được tự đổi môn/khối. Kết quả cần giáo viên kiểm tra, chỉnh sửa rồi mới lưu vào ngân hàng.'));
 const grid=node('div',{class:'aiqe-grid'});
 const subjectLabel=node('label',{},'Môn học (bắt buộc)');const subject=node('select');subject.append(new Option('— Chọn môn học —',''));subjects.forEach(s=>subject.append(new Option(s,s)));const other=node('input',{type:'text',placeholder:'Nhập tên môn học khác'});other.hidden=true;subject.addEventListener('change',()=>{other.hidden=subject.value!=='Khác';});
 subjectLabel.append(subject,other);
 const gradeLabel=node('label',{},'Khối / lớp');const grade=node('select');grade.append(new Option('— Chọn khối —',''));for(let i=1;i<=12;i++)grade.append(new Option('Khối '+i,String(i)));gradeLabel.append(grade);
 const fileLabel=node('label',{},'Tệp đề thi (tối đa 10 MB)');const file=node('input',{type:'file',accept:'.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,application/pdf,image/*'});fileLabel.append(file);
 grid.append(subjectLabel,gradeLabel,fileLabel);root.append(grid);
 const actions=node('div',{class:'aiqe-actions'});const extract=node('button',{type:'button',class:'ts-btn'},'① Phân tích và tách câu hỏi');const save=node('button',{type:'button',class:'ts-btn'},'② Duyệt và lưu câu đã chọn');save.disabled=true;actions.append(extract,save);root.append(actions);
 const resultLabel=node('label',{},'Kết quả AI — giáo viên có thể chỉnh sửa JSON trước khi lưu');const output=node('textarea',{spellcheck:'false',placeholder:'Kết quả phân tích sẽ xuất hiện tại đây. Kiểm tra kỹ câu hỏi, đáp án, hình ảnh và phân loại trước khi lưu.'});resultLabel.append(output);root.append(resultLabel);
 const status=node('div',{class:'aiqe-status'},'Chưa tải tệp. Môn học và khối đã chọn sẽ được giữ cố định cho lần phân tích này.');root.append(status);
 extract.addEventListener('click',async()=>{
  const chosen=subject.value==='Khác'?other.value.trim():subject.value;
  if(!chosen){status.textContent='Hãy chọn môn học trước khi tải file.';subject.focus();return;}
  if(!grade.value){status.textContent='Hãy chọn khối/lớp.';grade.focus();return;}
  if(!file.files?.[0]){status.textContent='Hãy chọn file đề thi.';return;}
  const f=file.files[0];if(f.size>10*1024*1024){status.textContent='File vượt quá 10 MB.';return;}
  extract.disabled=true;save.disabled=true;status.textContent='Đang đọc tệp và gửi yêu cầu phân tích đến AI trên VPS…';
  try{
   const bytes=new Uint8Array(await f.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   const mime=f.type||({pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[f.name.split('.').pop().toLowerCase()]||'');
   const response=await fetch('/api/ai/extract-questions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({subject:chosen,grade:grade.value,name:f.name,type:mime,data:'data:'+mime+';base64,'+btoa(binary)})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Không tách được đề.');
   output.value=JSON.stringify(data,null,2);save.disabled=false;
   const pending=data.questions.filter(q=>q.needsTeacherReview).length;
   status.textContent='Đã tách '+data.questions.length+' câu từ '+f.name+'. '+pending+' câu cần kiểm tra phân loại/nội dung. Môn: '+chosen+' · Khối '+grade.value+'. '+(data.warnings||[]).join('\n');
  }catch(e){status.textContent='Lỗi: '+e.message;}finally{extract.disabled=false;}
 });
 save.addEventListener('click',()=>{
  try{const data=JSON.parse(output.value);if(!Array.isArray(data.questions)||!data.questions.length)throw Error('Không có danh sách câu hỏi hợp lệ.');
   const chosen=subject.value==='Khác'?other.value.trim():subject.value;
   if(data.subject!==chosen||String(data.grade)!==grade.value)throw Error('Môn/khối trong kết quả không khớp lựa chọn ban đầu. Hãy phân tích lại.');
   if(!window.TS?.importExtractedQuestions)throw Error('Chức năng lưu chưa sẵn sàng. Hãy tải lại trang.');
   const count=window.TS.importExtractedQuestions(data.questions,{subject:chosen,grade:grade.value});
   status.textContent='Đã lưu '+count+' câu ở trạng thái CHƯA KIỂM ĐỊNH. Giáo viên cần tiếp tục kiểm định và duyệt trước khi sử dụng.';
   save.disabled=true;
  }catch(e){status.textContent='Chưa lưu: '+e.message;}
 });
 bank.parentNode.insertBefore(root,bank);
}
const style=document.createElement('style');style.textContent=css;document.head.append(style);
const observer=new MutationObserver(mount);
function start(){mount();observer.observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();