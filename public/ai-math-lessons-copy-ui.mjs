// Force deployment of the standalone AI lesson UI module; served directly from public assets.
let uiDocument=document;
const $=(tag,attrs={},text='')=>{const n=uiDocument.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='style')n.style.cssText=v;else if(k==='class')n.className=v;else n.setAttribute(k,v)}if(text)n.textContent=text;return n};
const css='width:100%;box-sizing:border-box;padding:9px;border:1px solid #cbd5e1;border-radius:9px;background:white;font:13px Inter,Arial,sans-serif';
function field(label,control){const w=$('label',{style:'display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155'});w.append($('span',{},label),control);return w}
function select(){return $('select',{style:css})}
function findHost(){return document.getElementById('ai-math-lessons-mount')}
function buildPrompt(meta){
 const lines=[
  '# YÊU CẦU SOẠN BÀI GIẢNG TOÁN THEO CHƯƠNG TRÌNH GDPT 2018',
  '',
  '## 1. Vai trò',
  'Bạn là chuyên gia thiết kế bài giảng Toán THCS và THPT. Hãy soạn bài chính xác, phù hợp lứa tuổi, đúng trọng tâm bài được chỉ định. Không tự đổi tên hoặc chuyển sang bài khác.',
  '',
  '## 2. Thông tin bài học',
  '- **Môn:** Toán',
  '- **Khối:** '+meta.grade,
  '- **Bộ sách / tập:** '+meta.book,
  '- **Chương:** '+meta.chapter,
  '- **Bài học:** '+meta.lesson,
  '- **Chương trình:** GDPT 2018',
  '',
  '## 3. Nội dung bắt buộc',
  '1. Mục tiêu: kiến thức, năng lực toán học, năng lực chung và phẩm chất.',
  '2. Thiết bị và học liệu, phân rõ phần chuẩn bị của giáo viên và học sinh.',
  '3. Tiến trình dạy học: khởi động, hình thành kiến thức, luyện tập, vận dụng. Mỗi hoạt động phải có mục tiêu, nội dung, sản phẩm, thời lượng và cách tổ chức.',
  '4. Nội dung bài giảng có giải thích dễ hiểu, điều kiện áp dụng, ví dụ giải từng bước và lỗi sai thường gặp.',
  '5. Câu hỏi gợi mở, bài tập phân hóa từ nhận biết đến vận dụng cao, kèm đáp án và lời giải riêng dành cho giáo viên.',
  '6. Mô tả rõ hình hình học, bảng, trục số, đồ thị hoặc sơ đồ cần minh họa; ưu tiên mô tả bằng văn bản hoặc bảng Markdown.',
  '7. Tạo phần tóm tắt cho học sinh tự học, không để lộ đáp án.',
  '8. Tạo 5–8 câu trắc nghiệm với lựa chọn A/B/C/D. Để đáp án và lời giải ở mục riêng dành cho giáo viên.',
  '9. Công thức Toán phải viết bằng LaTeX: dùng $...$ cho công thức trong dòng và $$...$$ cho công thức riêng dòng. Không viết công thức dưới dạng ảnh, HTML hoặc MathML.',
  '10. Không tuyên bố nội dung là trích nguyên văn sách. Đây là bản soạn tham khảo để giáo viên kiểm duyệt.',
  '',
  '## 4. Cấu trúc giáo án',
  '- Phần đầu: tên trường, tổ chuyên môn, giáo viên Bùi Văn Được, tên bài, môn học, lớp, thời gian và số tiết.',
  '- **I. MỤC TIÊU:** 1. Kiến thức/kĩ năng; 2. Năng lực; 3. Phẩm chất.',
  '- **II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU:** phân rõ Giáo viên và Học sinh.',
  '- **III. TIẾN TRÌNH DẠY HỌC:** mở đầu; bảng kế hoạch hoạt động tổng quát; từng hoạt động gồm a) Mục tiêu, b) Nội dung, c) Sản phẩm, d) Tổ chức thực hiện.',
  '- **IV. PHỤ LỤC:** phiếu học tập, bài tập, đáp án/hướng dẫn dành cho giáo viên, công cụ đánh giá và rút kinh nghiệm.',
  '',
  '## 5. Bảng hoạt động GV–HS bắt buộc',
  'Trong TỪNG hoạt động dạy học chi tiết, phải tạo đúng MỘT bảng Markdown có đúng 2 cột và đủ 4 hàng nội dung. Mỗi hàng gồm cả nhiệm vụ của GV và việc làm/sản phẩm tương ứng của HS. Dùng đúng mẫu dưới đây rồi thay nội dung cụ thể:',
  '',
  '| Hoạt động của Giáo viên (GV) | Hoạt động của Học sinh (HS) & Sản phẩm |',
  '|---|---|',
  '| **Bước 1. Chuyển giao nhiệm vụ**<br>GV nêu nhiệm vụ, yêu cầu, học liệu và thời lượng. | **Bước 1. Chuyển giao nhiệm vụ**<br>HS tiếp nhận nhiệm vụ, xác định yêu cầu và sản phẩm cần hoàn thành. |',
  '| **Bước 2. Thực hiện nhiệm vụ**<br>GV quan sát, hỗ trợ và gợi mở khi cần. | **Bước 2. Thực hiện nhiệm vụ**<br>HS làm việc cá nhân/nhóm, thực hiện nhiệm vụ và tạo sản phẩm. |',
  '| **Bước 3. Báo cáo, thảo luận**<br>GV tổ chức báo cáo, đặt câu hỏi và điều phối thảo luận. | **Bước 3. Báo cáo, thảo luận**<br>HS trình bày sản phẩm, giải thích và nhận xét/phản biện. |',
  '| **Bước 4. Kết luận, nhận định**<br>GV nhận xét, chuẩn hóa kiến thức và đánh giá. | **Bước 4. Kết luận, nhận định**<br>HS tự đánh giá, ghi nhớ kết luận và điều chỉnh sản phẩm. |',
  '',
  'QUY TẮC KHÔNG ĐƯỢC VI PHẠM:',
  '- Không tạo bảng chỉ có một hàng “Bước 1” rồi đưa phần việc của GV/HS ra ngoài bảng.',
  '- Không viết nội dung GV và HS thành các đoạn văn có dấu | ở ngoài bảng.',
  '- Không tách một bước thành các dòng Markdown riêng; mỗi bước phải nằm trọn trong một hàng có đủ hai ô.',
  '- Trong nội dung ô, nếu cần xuống dòng chỉ dùng <br>. Không đặt ký tự | đơn lẻ trong nội dung ô; với giá trị tuyệt đối/hệ điều kiện, dùng LaTeX như $\\\\lvert x\\\\rvert$ hoặc $\\\\mid$.',
  '- Không chèn dòng trống giữa các hàng của cùng một bảng.',
  '',
  '## 6. Định dạng đầu ra',
  '- Chỉ trả về Markdown thuần có tiêu đề #, ##, ###, danh sách và bảng Markdown.',
  '- Không trả JSON; không bọc toàn bộ bài trong code fence; không thay Markdown bằng HTML.',
  '- Công thức phải dùng LaTeX như $f^{\\\\prime}(x)$, $\\\\frac{a}{b}$, $\\\\sqrt{x}$; không dùng MathML.',
  '- Đáp án không xuất hiện trong phần tóm tắt dành cho học sinh.',
  '- Cuối bài ghi: “Bản soạn tham khảo theo Chương trình GDPT 2018; giáo viên cần kiểm duyệt trước khi sử dụng; không phải nội dung trích nguyên văn sách.”',
  '',
  '**CHỈ TRẢ VỀ GIÁO ÁN MARKDOWN HOÀN CHỈNH.**'
 ];
 return lines.join('\n');
}
function markdownValue(value){
 if(value==null)return '';
 if(typeof value==='string')return value.trim();
 if(Array.isArray(value))return value.map(item=>typeof item==='string'?'- '+item:'- '+JSON.stringify(item)).join('\n');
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
 for(const [heading,value] of sections){const md=markdownValue(value);if(md.trim())out+='## '+heading+'\n\n'+md+'\n\n';}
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
 const requestedName=String(fileName||'giao-an.md').replace(/[\\/:*?"<>|]+/g,'-');
 const safeName=/\.md$/i.test(requestedName)?requestedName:requestedName.replace(/\.[^.]+$/,'')+'.md';
 const markdown=String(textValue??'').replace(/^\uFEFF/,'');
 const blob=new Blob(['\ufeff',markdown],{type:'text/markdown;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=$('a');
 a.href=url;a.download=safeName;a.style.display='none';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 return {fileName:safeName,mimeType:blob.type,size:blob.size};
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
  const mdActions=$('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
  const downloadMd=$('button',{type:'button',style:'padding:10px 15px;border:0;border-radius:9px;background:#0f766e;color:white;font-weight:800;cursor:pointer'},'⬇ Tải giáo án Markdown (.md)');
  const useInEditor=$('button',{type:'button',style:'padding:10px 15px;border:1px solid #a5b4fc;border-radius:9px;background:white;color:#3730a3;font-weight:800;cursor:pointer'},'↙ Đưa nội dung vào khung giáo án');
  const chooseMd=$('label',{style:'padding:10px 15px;border:1px solid #cbd5e1;border-radius:9px;background:white;color:#334155;font-weight:700;cursor:pointer'},'📂 Chọn tệp .md');
  const fileInput=$('input',{type:'file',accept:'.md,.txt,text/markdown,text/plain',style:'display:none'});
  chooseMd.append(fileInput);mdActions.append(downloadMd,useInEditor,chooseMd);mdPanel.append(mdActions);
  const mdStatus=$('p',{role:'status',style:'font-size:12px;color:#475569;margin:0'},'Chờ nội dung Markdown từ Gemini. Có thể dán câu trả lời hoặc chọn tệp .md/.txt.');mdPanel.append(mdStatus);
  body.append(mdPanel);
  fileInput.addEventListener('change',async()=>{const file=fileInput.files?.[0];if(!file)return;if(file.size>10*1024*1024){mdStatus.textContent='Tệp tối đa 10 MB.';fileInput.value='';return}try{answerBox.value=await file.text();mdStatus.textContent='Đã đọc '+file.name+'. Kiểm tra nội dung rồi tải .md hoặc đưa vào khung giáo án.';}catch(e){mdStatus.textContent='Không đọc được tệp: '+e.message;}finally{fileInput.value='';}});
  function getLessonMarkdown(){let markdown=answerBox.value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();if(!markdown)throw Error('Thầy hãy dán nội dung Markdown Gemini đã soạn hoặc chọn tệp .md/.txt.');const fence=String.fromCharCode(96).repeat(3);if(markdown.startsWith(fence)&&markdown.endsWith(fence)){const firstBreak=markdown.indexOf('\n'),opening=firstBreak>=0?markdown.slice(0,firstBreak).slice(3).trim():'';if(firstBreak>=0&&/^(?:markdown|md)?$/i.test(opening))markdown=markdown.slice(firstBreak+1,-3).trim();}if(/^\s*<(?:!doctype\s+html|html|body)\b/i.test(markdown))throw Error('Nội dung Gemini là HTML, chưa phải Markdown thuần.');if(!/^#\s+\S/m.test(markdown))throw Error('Chưa tìm thấy tiêu đề Markdown bắt đầu bằng #.');return markdown;}
  useInEditor.addEventListener('click',()=>{try{const markdown=getLessonMarkdown(),editor=document.getElementById('lp-content');if(!editor)throw Error('Không tìm thấy khung Nội dung giáo án. Hãy mở mục Soạn giáo án rồi thử lại.');editor.value=markdown;editor.dispatchEvent(new Event('input',{bubbles:true}));mdStatus.textContent='Đã đưa nội dung Markdown vào khung Nội dung giáo án. Thầy có thể xem trước, lưu và xuất Word ngay bên dưới.';mdStatus.style.color='#047857';editor.scrollIntoView({behavior:'smooth',block:'center'});}catch(e){mdStatus.textContent=e.message;mdStatus.style.color='#b91c1c';}});
  downloadMd.addEventListener('click',()=>{
   let markdown;try{markdown=getLessonMarkdown()}catch(e){mdStatus.textContent=e.message;mdStatus.style.color='#b91c1c';return}
   const title=(markdown.match(/^#\s+(.+)$/m)||[])[1]||lesson.options[lesson.selectedIndex]?.text||'giao-an';
   const safe=title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase()||'giao-an';
   const file=downloadMarkdown(markdown+'\n',safe+'.md');
   mdStatus.textContent='Đã tải '+file.fileName+' · Markdown (.md) · UTF-8. Công thức LaTeX và bảng Markdown được giữ nguyên.';mdStatus.style.color='#047857';
  });

 }catch(e){loading.textContent=e.message;loading.style.color='#b91c1c'}
}
let queued=false;function scheduleMount(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;mount().catch(()=>{})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})},{once:true});else{scheduleMount();new MutationObserver(scheduleMount).observe(document.documentElement,{childList:true,subtree:true})}
