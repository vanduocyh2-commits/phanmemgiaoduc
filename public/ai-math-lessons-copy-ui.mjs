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
 '3. Tiến trình dạy học: khởi động, hình thành kiến thức, luyện tập, vận dụng. Trong TỪNG hoạt động, bắt buộc trình bày bảng Markdown đúng 2 cột: “Hoạt động của Giáo viên (GV)” và “Hoạt động của Học sinh (HS) & Sản phẩm”. Không được gộp thành một cột hoặc viết hoạt động GV và HS nối tiếp thành đoạn văn.',
 '4. Nội dung bài giảng có giải thích dễ hiểu, công thức, điều kiện áp dụng, ví dụ giải từng bước và lỗi sai thường gặp.',
 '5. Câu hỏi gợi mở, bài tập phân hóa từ nhận biết đến vận dụng cao, kèm đáp án và lời giải dành riêng cho giáo viên.',
 '6. Mô tả rõ hình hình học, bảng, trục số, đồ thị hoặc sơ đồ cần minh họa; ưu tiên mô tả bằng văn bản/ASCII/ bảng Markdown, không dùng hình ảnh bên ngoài nếu không cần thiết.',
 '7. Tạo bản tóm tắt ngắn gọn cho học sinh tự học, ngôn ngữ dễ hiểu, không để lộ đáp án bài luyện tập.',
 '8. Tạo 5–8 câu trắc nghiệm; mỗi câu có 2–4 lựa chọn A/B/C/D. Đặt đáp án và lời giải trong mục riêng dành cho giáo viên, tuyệt đối không đặt cạnh câu hỏi của học sinh.',
 '9. Công thức toán phải chính xác, viết bằng LaTeX; kiểm tra lại toàn bộ phép tính và đáp án.',
 '10. Không tuyên bố đây là nội dung trích nguyên văn sách. Đây là bản soạn tham khảo, giáo viên phải kiểm duyệt trước khi sử dụng.',
 '',
 'ĐỊNH DẠNG ĐẦU RA BẮT BUỘC:',
 '- Chỉ trả về nội dung Markdown thuần, KHÔNG trả JSON, KHÔNG bọc trong Markdown code fence.',
 '- Dùng # cho tên bài; ## cho các phần; ### cho hoạt động, ví dụ và bài tập.',
 '- BẮT BUỘC trình bày tiến trình dạy học bằng bảng Markdown 2 cột ở tất cả các hoạt động: cột trái “Hoạt động của Giáo viên (GV)”, cột phải “Hoạt động của Học sinh (HS) & Sản phẩm”. Mỗi bảng phải có đủ 4 hàng tương ứng Bước 1: Chuyển giao nhiệm vụ; Bước 2: Thực hiện nhiệm vụ; Bước 3: Báo cáo, thảo luận; Bước 4: Kết luận, nhận định. Nội dung GV và HS phải nằm song song cùng hàng; không được thay bảng bằng gạch đầu dòng hoặc đoạn văn.',
 '- Bố cục phải giống mẫu giáo án nhà trường: phần đầu ghi tên trường, tổ chuyên môn, họ tên giáo viên, tên bài, môn học, lớp, thời gian/tiết theo PPCT. Sau đó đúng 4 phần chính: I. MỤC TIÊU (1. Kiến thức/kĩ năng; 2. Năng lực; 3. Phẩm chất); II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU (phân rõ Giáo viên/Học sinh); III. TIẾN TRÌNH DẠY HỌC (mở đầu nêu thời lượng và nội dung trọng tâm; bảng kế hoạch tổ chức hoạt động; từng hoạt động có a) Mục tiêu, b) Nội dung, c) Sản phẩm, d) Tổ chức thực hiện bằng bảng đúng 2 cột GV–HS và đủ 4 bước); IV. PHỤ LỤC (phiếu học tập, bài tập, đáp án/hướng dẫn, đánh giá rút kinh nghiệm). Có thể bổ sung ví dụ, lỗi sai, câu hỏi gợi mở và bài tập phân hóa vào đúng phần phù hợp, không phá vỡ 4 phần chính.',
 '- Trong mục câu hỏi trắc nghiệm, chỉ hiện câu hỏi và lựa chọn. Đặt đáp án đúng, chỉ số đáp án (bắt đầu từ 0) và giải thích ở mục riêng dành cho giáo viên.',
 '- Không đưa đáp án vào phần tóm tắt học sinh. Không bỏ sót mục nào; không viết sơ sài hoặc chỉ đưa dàn ý.',
 '- Cuối bài ghi rõ: Bản soạn tham khảo theo Chương trình GDPT 2018; giáo viên cần kiểm duyệt trước khi sử dụng; không phải nội dung trích nguyên văn sách.',
 '',
 'CHỈ TRẢ VỀ GIÁO ÁN MARKDOWN HOÀN CHỈNH.'
 ].join('\\n');
}
function markdownValue(value){
 if(value==null)return '';
 if(typeof value==='string')return value.trim();
 if(Array.isArray(value))return value.map((item,i)=>typeof item==='string'?'- '+item:('- '+JSON.stringify(item))).join('\n');
 if(typeof value==='object')return Object.entries(value).map(([k,v])=>'**'+k+':**\n\n'+markdownValue(v)).join('\n\n');
 return String(value);
}
function lessonToMarkdown(data,meta){
 const sections=[
  ['Mục tiêu',data.objectives],
  ['Thiết bị và học liệu',data.equipment],
  ['Tiến trình hoạt động dạy học',data.activities],
  ['Nội dung bài giảng, ví dụ và minh họa',data.content],
  ['Luyện tập, đánh giá, đáp án và lời giải dành cho giáo viên',data.assessment],
  ['Bản tóm tắt dành cho học sinh',data.studentSummary]
 ];
 let out='# '+(data.title||meta.lesson)+'\n\n';
 out+='- **Môn:** Toán\n- **Khối:** '+meta.grade+'\n- **Bộ sách / tập:** '+meta.book+'\n- **Chương:** '+meta.chapter+'\n- **Bài học:** '+meta.lesson+'\n- **Chương trình:** GDPT 2018\n\n';
 for(const [heading,value] of sections){if(value!==undefined&&value!==null&&String(markdownValue(value)).trim())out+='## '+heading+'\n\n'+markdownValue(value)+'\n\n';}
 if(Array.isArray(data.studentExercises)&&data.studentExercises.length){
  out+='## Câu hỏi trắc nghiệm tương tác\n\n';
  data.studentExercises.forEach((q,i)=>{
   out+='### Câu '+(i+1)+'. '+markdownValue(q.question)+'\n\n';
   (q.options||[]).forEach((option,j)=>{out+='- '+String.fromCharCode(65+j)+'. '+markdownValue(option)+'\n';});
   out+='\n**Đáp án đúng (chỉ dành cho giáo viên):** '+(Number.isInteger(q.correctIndex)?String.fromCharCode(65+q.correctIndex):'Chưa xác định')+'\n\n';
   if(q.explanation)out+='**Giải thích:** '+markdownValue(q.explanation)+'\n\n';
  });
 }
 out+='---\n\n*Bản soạn tham khảo theo Chương trình GDPT 2018; giáo viên cần kiểm duyệt trước khi sử dụng. Không phải nội dung trích nguyên văn sách.*\n';
 return out;
}
function downloadMarkdown(textValue,fileName){
 const blob=new Blob(['\ufeff',textValue],{type:'text/markdown;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=$('a',{href:url,download:fileName});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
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
  const mdPanel=$('div',{style:'display:grid;gap:8px;margin-top:14px;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff'});
  mdPanel.append($('strong',{style:'font-size:14px;color:#312e81'},'📄 Tải giáo án Markdown (.md)'));
  mdPanel.append($('p',{style:'font-size:12px;line-height:1.5;color:#475569;margin:0'},'Gemini sẽ trả thẳng giáo án Markdown, không còn JSON. Sao chép toàn bộ phần trả lời của Gemini, dán vào ô dưới đây rồi tải file .md. Công thức LaTeX, bảng, đề mục và phần đáp án giáo viên được giữ nguyên.'));
  const answerBox=$('textarea',{rows:'12',placeholder:'Dán toàn bộ giáo án Markdown do Gemini trả về vào đây…',style:css+';resize:vertical;line-height:1.6'});
  mdPanel.append(answerBox);
  const downloadMd=$('button',{type:'button',style:'justify-self:start;padding:10px 15px;border:0;border-radius:9px;background:#0f766e;color:white;font-weight:800;cursor:pointer'},'⬇ Tải giáo án Markdown (.md)');
  mdPanel.append(downloadMd);
  const mdStatus=$('p',{role:'status',style:'font-size:12px;color:#475569;margin:0'},'Chờ nội dung Markdown từ Gemini.');mdPanel.append(mdStatus);body.append(mdPanel);
  downloadMd.addEventListener('click',()=>{
   const markdown=answerBox.value.trim();
   if(!markdown){mdStatus.textContent='Thầy hãy dán nội dung Markdown Gemini đã soạn vào ô trên.';mdStatus.style.color='#b91c1c';return}
   if(!/^#\\s+\\S/m.test(markdown)){mdStatus.textContent='Nội dung chưa có tiêu đề Markdown bắt đầu bằng #. Hãy kiểm tra đã sao chép đầy đủ giáo án từ Gemini.';mdStatus.style.color='#b91c1c';return}
   const title=(markdown.match(/^#\\s+(.+)$/m)||[])[1]||lesson.options[lesson.selectedIndex]?.text||'giao-an';
   const safe=title.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase()||'giao-an';
   downloadMarkdown(markdown+'\\n',safe+'.md');
   mdStatus.textContent='Đã tải file '+safe+'.md. Công thức LaTeX và cấu trúc Markdown được giữ nguyên.';mdStatus.style.color='#047857';
  });

 }catch(e){loading.textContent=e.message;loading.style.color='#b91c1c'}
}
let queued=false;function scheduleMount(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;mount().catch(()=>{})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})},{once:true});else{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})}
