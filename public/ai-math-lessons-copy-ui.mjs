// Force deployment of the standalone AI lesson UI module; served directly from public assets.
let uiDocument=document;
const $=(tag,attrs={},text='')=>{const n=uiDocument.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='style')n.style.cssText=v;else if(k==='class')n.className=v;else n.setAttribute(k,v)}if(text)n.textContent=text;return n};
const css='width:100%;box-sizing:border-box;padding:9px;border:1px solid #cbd5e1;border-radius:9px;background:white;font:13px Inter,Arial,sans-serif';
function field(label,control){const w=$('label',{style:'display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155'});w.append($('span',{},label),control);return w}
function select(){return $('select',{style:css})}
function findHost(){return document.getElementById('ai-math-lessons-mount')}
function buildPrompt(meta){
 return [
 'Bạn là chuyên gia thiết kế bài giảng Toán THCS và THPT theo Chương trình GDPT 2018 Việt Nam.',
 'Hãy soạn một bài giảng đầy đủ, chính xác, phù hợp lứa tuổi và đúng trọng tâm bài học được chỉ định. Không tự đổi tên hoặc chuyển nội dung sang bài khác.',
 'THÔNG TIN BÀI HỌC:',
 'Môn: Toán',
 'Khối: '+meta.grade,
 'Bộ sách / tập: '+meta.book,
 'Chương: '+meta.chapter,
 'Bài học: '+meta.lesson,
 'Chương trình: GDPT 2018',
 'Bộ sách: Kết nối tri thức với cuộc sống',
 '',
 'YÊU CẦU NỘI DUNG:',
 '1. Mục tiêu: kiến thức, năng lực toán học và phẩm chất.',
 '2. Thiết bị và học liệu cần chuẩn bị.',
 '3. Tiến trình dạy học: khởi động, hình thành kiến thức, luyện tập, vận dụng; nêu hoạt động của giáo viên và học sinh.',
 '4. Nội dung bài giảng có giải thích dễ hiểu, công thức, điều kiện áp dụng, ví dụ giải từng bước và lỗi sai thường gặp.',
 '5. Câu hỏi gợi mở, bài tập phân hóa từ nhận biết đến vận dụng cao, kèm đáp án và lời giải dành riêng cho giáo viên.',
 '6. Mô tả rõ hình hình học, bảng, trục số, đồ thị hoặc sơ đồ cần minh họa; không dùng hình ảnh bên ngoài nếu không cần thiết.',
 '7. Tạo bản tóm tắt trực tuyến ngắn gọn cho học sinh tự học, ngôn ngữ dễ hiểu, không để lộ đáp án bài luyện tập.',
 '8. Tạo 5–8 câu trắc nghiệm tương tác; mỗi câu có 2–4 lựa chọn, chỉ số đáp án đúng bắt đầu từ 0 và lời giải thích.',
 '9. Công thức toán phải chính xác, viết bằng LaTeX; kiểm tra lại toàn bộ phép tính và đáp án.',
 '10. Không tuyên bố đây là nội dung trích nguyên văn sách. Đây là bản soạn tham khảo, giáo viên phải kiểm duyệt trước khi sử dụng.',
 '',
 'HÃY TRẢ VỀ KẾT QUẢ THEO CẤU TRÚC JSON THUẦN, KHÔNG THÊM MARKDOWN FENCE, với các trường:',
 '{',
 '  "title": "Tên bài học",',
 '  "objectives": "Mục tiêu",',
 '  "equipment": "Thiết bị và học liệu",',
 '  "activities": "Tiến trình hoạt động dạy học",',
 '  "content": "Nội dung bài giảng, ví dụ và minh họa",',
 '  "assessment": "Luyện tập, đánh giá, đáp án và lời giải dành cho giáo viên",',
 '  "studentSummary": "Bản tóm tắt dành cho học sinh",',
 '  "studentExercises": [{"id":"q1","question":"Câu hỏi","options":["A","B","C","D"],"correctIndex":0,"explanation":"Giải thích"}]',
 '}',
 'Chỉ trả về JSON hợp lệ, đủ các trường trên.'
 ].join('\n');
}
async function copyText(value,visibleBox){
 try{
  if(window.isSecureContext&&navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return true}
 }catch(_){}
 try{
  const box=$('textarea',{style:css+';position:fixed;left:0;top:0;opacity:0.01;z-index:-1'});box.value=value;document.body.append(box);box.focus();box.select();box.setSelectionRange(0,box.value.length);const ok=document.execCommand('copy');box.remove();if(ok)return true;
 }catch(_){}
 if(visibleBox){visibleBox.style.display='block';visibleBox.focus();visibleBox.select();visibleBox.setSelectionRange(0,visibleBox.value.length)}
 return false;
}
async function mount(){
 uiDocument=document;const host=findHost();if(!host)return;
 const roots=[...document.querySelectorAll('#ai-math-lessons')];roots.slice(1).forEach(x=>x.remove());
 if(document.getElementById('ai-math-lessons'))return;
 const root=$('section',{id:'ai-math-lessons',style:'margin:16px 0 4px;padding:15px;border:1px solid #c7d2fe;border-radius:14px;background:linear-gradient(135deg,#f5f3ff,#eff6ff);font-family:Inter,Arial,sans-serif'});
 const bar=$('div',{style:'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap'});
 bar.append($('strong',{style:'font-size:15px;color:#312e81'},'✨ AI thiết kế bài giảng & bài học học sinh'),$('span',{style:'padding:7px 11px;border:1px solid #a5b4fc;border-radius:8px;background:white;color:#3730a3;font-size:12px;font-weight:800'},'Soạn bằng Gemini'),$('span',{style:'font-size:11px;color:#64748b'},'Toán KNTT · GDPT 2018 · Lớp 6–12'));
 root.append(bar);
 const body=$('div',{style:'display:grid;gap:10px;margin-top:12px'});
 body.append($('p',{style:'font-size:12px;line-height:1.6;color:#475569;margin:0'},'Chọn khối, sách, chương và bài học. Website sẽ tạo câu lệnh ngay trên trình duyệt để sao chép sang Gemini; VPS không gọi dịch vụ AI.'));
 const loading=$('p',{role:'status',style:'font-size:12px;color:#64748b;margin:8px 0'},'Đang tải danh mục bài học…');body.append(loading);root.append(body);host.append(root);
 try{
  const response=await fetch('/question-bank-catalog.json',{cache:'no-store'});if(!response.ok)throw Error('Không tải được danh mục sách Toán.');
  const cat=await response.json();
  const grid=$('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:9px'});
  const grade=select(),book=select(),chapter=select(),lesson=select();
  const fill=(s,placeholder,rows,label)=>{s.replaceChildren();const first=$('option',{value:''},placeholder);s.append(first);for(const x of rows){s.append($('option',{value:x.id},label(x)))}};
  fill(grade,'Chọn khối',cat.grades.map(x=>({id:String(x)})),x=>'Lớp '+x.id);
  const updateBooks=()=>{const rows=cat.books.filter(x=>String(x.grade)===grade.value);fill(book,'Chọn sách / tập',rows,x=>x.label);fill(chapter,'Chọn chương',[],x=>x.title);fill(lesson,'Chọn bài học',[],x=>x.title)};
  const updateChapters=()=>{const b=cat.books.find(x=>x.id===book.value);fill(chapter,'Chọn chương',b?.chapters||[],x=>'Chương '+x.order+'. '+x.title);fill(lesson,'Chọn bài học',[],x=>x.title)};
  const updateLessons=()=>{const b=cat.books.find(x=>x.id===book.value),c=b?.chapters.find(x=>x.id===chapter.value);fill(lesson,'Chọn bài học',c?.lessons||[],x=>x.title)};
  grade.addEventListener('change',updateBooks);book.addEventListener('change',updateChapters);chapter.addEventListener('change',updateLessons);
  grid.append(field('Khối lớp',grade),field('Sách / tập',book),field('Chương',chapter),field('Bài học',lesson));body.append(grid);
  loading.remove();
  const status=$('p',{role:'status',style:'font-size:12px;color:#475569;margin:8px 0'},'Sẵn sàng tạo câu lệnh.');body.append(status);
  const actions=$('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
  const copyOpen=$('button',{type:'button',style:'flex:1;min-width:220px;padding:11px 15px;border:0;border-radius:9px;background:#4f46e5;color:white;font-weight:800;cursor:pointer'},'✨ Sao chép câu lệnh & Mở Gemini');
  const copyOnly=$('button',{type:'button',style:'padding:11px 15px;border:1px solid #a5b4fc;border-radius:9px;background:white;color:#3730a3;font-weight:800;cursor:pointer'},'📋 Chỉ sao chép câu lệnh');
  actions.append(copyOpen,copyOnly);body.append(actions);
  const promptBox=$('textarea',{rows:'9',readonly:'readonly',style:css+';resize:vertical;line-height:1.6;display:none'});promptBox.setAttribute('aria-label','Câu lệnh gửi Gemini');body.append(promptBox);
  const make=()=>{if(!grade.value||!book.value||!chapter.value||!lesson.value)throw Error('Hãy chọn đầy đủ khối, sách, chương và bài học.');return buildPrompt({grade:grade.options[grade.selectedIndex].text,book:book.options[book.selectedIndex].text,chapter:chapter.options[chapter.selectedIndex].text,lesson:lesson.options[lesson.selectedIndex].text})};
  promptBox.addEventListener('click',()=>{promptBox.focus();promptBox.select();promptBox.setSelectionRange(0,promptBox.value.length)});
  copyOnly.addEventListener('click',async()=>{try{const prompt=make();promptBox.value=prompt;promptBox.style.display='block';const copied=await copyText(prompt,promptBox);status.textContent=copied?'Đã sao chép toàn bộ câu lệnh. Bạn có thể dán vào Gemini.':'Chưa được cấp quyền sao chép tự động. Nội dung đã được chọn; nhấn Ctrl+C (hoặc ⌘C) để sao chép.'}catch(e){status.textContent=e.message;if(promptBox.value){promptBox.style.display='block';promptBox.focus();promptBox.select()}}});
  copyOpen.addEventListener('click',async()=>{try{const prompt=make();promptBox.value=prompt;promptBox.style.display='block';const tab=window.open('https://gemini.google.com/app','_blank');const copied=await copyText(prompt,promptBox);status.textContent=copied?'Đã sao chép toàn bộ câu lệnh và mở Gemini ở tab mới. Hãy dán bằng Ctrl+V.':'Gemini đã được mở. Nội dung câu lệnh đang được chọn; nhấn Ctrl+C để sao chép, sau đó dán vào Gemini bằng Ctrl+V.';if(!tab)status.textContent+=' Nếu Gemini chưa mở, hãy cho phép cửa sổ bật lên rồi bấm lại.'}catch(e){status.textContent=e.message;if(promptBox.value){promptBox.style.display='block';promptBox.focus();promptBox.select()}}});
 }catch(e){loading.textContent=e.message;loading.style.color='#b91c1c'}
}
let queued=false;function scheduleMount(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;mount().catch(()=>{})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})},{once:true});else{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})}
