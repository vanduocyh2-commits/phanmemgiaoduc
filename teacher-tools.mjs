// Shared validation for answer imports and repeat attempts; no browser dependencies.
export const attemptNo=r=>Number.isInteger(r?.attemptNo)&&r.attemptNo>0?r.attemptNo:1;
export const pupilRows=(rows,a,cid,sbd)=>rows.filter(r=>r.assignmentId===a.id&&r.classId===cid&&r.sbd===sbd);
export const attemptLimit=a=>a.maxAttempts===0?0:Number.isInteger(a.maxAttempts)&&a.maxAttempts>0?a.maxAttempts:1;
export function activeAttempt(d,a,cid,sbd){const subs=pupilRows(d.learningSubmissions,a,cid,sbd);return pupilRows(d.learningAttempts,a,cid,sbd).find(t=>!subs.some(s=>s.attemptId===t.id||attemptNo(s)===attemptNo(t)));}
export function nextAttemptNo(d,a,cid,sbd){return Math.max(0,...pupilRows(d.learningSubmissions,a,cid,sbd).map(attemptNo))+1;}
export function canAttempt(d,a,cid,sbd){return !!activeAttempt(d,a,cid,sbd)||!attemptLimit(a)||nextAttemptNo(d,a,cid,sbd)<=attemptLimit(a);}
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().replace(/[^a-z0-9]/g,'');
export function parseAnswerRows(rows,{code}={}){
 if(!Array.isArray(rows)||!rows.length||rows.length>1000)throw Error('File đáp án cần từ 1–400 câu.');
 const wide=rows.findIndex(r=>r.some(v=>/^(cau|q)1$/.test(norm(v))));if(wide>=0){const h=rows[wide].map(norm),cols=h.map((v,i)=>({i,n:Number(v.replace(/^(cau|q)/,''))})).filter(c=>/^(cau|q)\d+$/.test(h[c.i])),ci=h.findIndex(v=>['made','code','examcode'].includes(v)),data=rows.slice(wide+1).filter(r=>r.some(v=>String(v??'').trim())),picked=data.length===1?data[0]:data.find(r=>ci>=0&&String(r[ci]).trim()===String(code||'').trim());if(!picked)throw Error('File có nhiều mã đề: điền đúng Mã đề trong Thông tin trình bày rồi nhập lại.');return parseAnswerRows(cols.map(c=>[c.n,picked[c.i]]));}let header=rows.findIndex(r=>r.some(v=>['dapan','answer','answerkey'].includes(norm(v))));let records;
 if(header>=0){const h=rows[header].map(norm),col=names=>h.findIndex(v=>names.includes(v)),ci=col(['cau','cauhoi','question','stt','socau']),ai=col(['dapan','answer','answerkey']),ti=col(['loai','loaicau','type']),pi=col(['diem','points','score']);records=rows.slice(header+1).filter(r=>r.some(v=>String(v??'').trim())).map((r,i)=>({number:Number(ci<0?i+1:r[ci]),answer:r[ai],type:ti<0?'':r[ti],points:pi<0?'':r[pi]}));}
 else records=rows.filter(r=>r.some(v=>String(v??'').trim())).map((r,i)=>r.length===1?{number:i+1,answer:r[0]}:{number:Number(r[0]),answer:r[1],points:r[2],type:r[3]});
 if(!records.length||records.length>400)throw Error('File đáp án cần từ 1–400 câu.');const seen=new Set();
 const parsed=records.map((r,i)=>{if(!Number.isInteger(r.number)||r.number<1||seen.has(r.number))throw Error('Số câu phải là số nguyên dương, không trùng.');seen.add(r.number);let answer=String(r.answer??'').trim(),type=norm(r.type);type=['mcq','tn','tracnghiem','abcd'].includes(type)?'mcq':['tf','dungsai','ds'].includes(type)?'tf':['essay','tuluan','tl'].includes(type)?'essay':['short','ngan','traloingan'].includes(type)?'short':type?'invalid':/^[ABCD]$/i.test(answer)?'mcq':/^[ĐDS]{4}$/i.test(answer.replace(/[\s,;|.]/g,''))?'tf':'short';
 if(type==='invalid')throw Error('Loại câu: TN, ĐS, Ngắn hoặc TL.');
 if(type==='mcq'&&!/^[ABCD]$/i.test(answer))throw Error('Câu '+r.number+': đáp án TN phải là A/B/C/D.');if(type==='mcq')answer=answer.toUpperCase();
 let tfAnswers;if(type==='tf'){const code=answer.replace(/[\s,;|.]/g,'').toUpperCase();if(!/^[ĐDS]{4}$/.test(code))throw Error('Câu '+r.number+': dùng 4 ý Đ/S, ví dụ ĐSĐS.');tfAnswers=[...code].map(c=>c==='S'?'Sai':'Đúng');answer=tfAnswers.join('|');}
 if(!answer&&type!=='essay')throw Error('Thiếu đáp án câu '+r.number);const points=r.points===''||r.points===undefined?null:Number(String(r.points).replace(',','.'));if(points!==null&&(!Number.isFinite(points)||points<=0||points>10))throw Error('Điểm câu '+r.number+' không hợp lệ.');return {...r,type,answer,tfAnswers,points};}).sort((a,b)=>a.number-b.number);
 if(parsed.some((r,i)=>r.number!==i+1))throw Error('Đánh số câu liên tiếp từ 1.');const explicit=parsed.reduce((n,r)=>n+(r.points||0),0),missing=parsed.filter(r=>r.points===null).length,defaultPoint=missing?(10-explicit)/missing:0;if(missing&&defaultPoint<=0||!missing&&Math.abs(explicit-10)>.001)throw Error('Tổng điểm đáp án phải bằng 10.');return parsed.map(r=>({...r,points:r.points??defaultPoint}));
}
export function questionsFromKey(rows,previous=[],code){return parseAnswerRows(rows,{code}).map((r,i)=>{const old=previous[i],same=old?.type===r.type;return {...(same?old:{}),id:old?.id||'keyq_'+r.number,type:r.type,level:old?.level||'NB',text:old?.text||'Câu '+r.number+' — xem đề đính kèm',points:r.points,answer:r.answer,...(r.type==='mcq'?{options:same&&old.options?.length===4?old.options:['A trong đề','B trong đề','C trong đề','D trong đề']}:{}),...(r.type==='tf'?{tfAnswers:r.tfAnswers,statements:same&&old.statements?.length===4?old.statements:['Ý a trong đề','Ý b trong đề','Ý c trong đề','Ý d trong đề']}:{} )};});}

// The supplied TN Maker workbook stores exam codes across columns and restarts
// question numbering for each of its three parts.
export function parseKeyMatrix(rows,{mcqPoints=.25,tfPoints=1,shortPoints=.5,essayPoints=0}={}){const h=rows[0]||[],isMatrix=/cau.*made/i.test(String(h[0]||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^a-z0-9]/gi,''));if(!isMatrix)return null;const codes=h.slice(1).map(v=>String(v??'').trim());if(!codes.length||codes.length>64||codes.some(c=>!/^\d{3,4}$/.test(c))||new Set(codes).size!==codes.length)throw Error('Mỗi cột mã đề cần 3 hoặc 4 chữ số, không trùng.');const parts=[],counts=[0,0,0];let part=0,last=0;for(const r of rows.slice(1).filter(r=>r.some(v=>String(v??'').trim()))){const n=Number(r[0]);if(n===1&&last>0)part++;if(part>2||n!==counts[part]+1)throw Error('Đánh số liên tiếp từ 1 cho từng phần I, II, III.');counts[part]++;parts.push({part,n,row:r});last=n;}if(!parts.length)throw Error('File chưa có đáp án.');const variants={};for(let ci=0;ci<codes.length;ci++){const key=[['Câu','Đáp án','Điểm','Loại'],...parts.map((r,i)=>[i+1,String(r.row[ci+1]??'').trim(),[mcqPoints,tfPoints,shortPoints][r.part],['TN','ĐS','Ngắn'][r.part]])];if(Number(essayPoints)>0)key.push([key.length,'Giáo viên chấm tự luận',Number(essayPoints),'TL']);variants[codes[ci]]=questionsFromKey(key).map((q,i)=>({...q,part:parts[i]?parts[i].part+1:4,partNumber:parts[i]?.n||1}));}return {codes,variants,counts};}
export function parseKeyPayload(text){text=String(text||'').trim();if(!text||text.length>150000)throw Error('Nội dung đáp án rỗng hoặc quá dài.');try{const v=JSON.parse(text);if(v.kind==='edu-answer-key-v1'&&Array.isArray(v.rows))return {rows:v.rows,code:String(v.code||'101')};if(Array.isArray(v))return {rows:v};if(Array.isArray(v.questions)){const rows=[['Câu','Đáp án','Điểm','Loại'],...v.questions.map((q,i)=>[i+1,q.answer,q.points??'',q.type??''])];return {rows,code:String(v.code||'101')};}}catch(e){if(e.message.includes('Nội dung'))throw e;}
 if(/^https?:\/\//i.test(text))throw Error('QR này chứa đường dẫn, không chứa bảng đáp án. Không tự mở liên kết.');const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const rows=lines.map((line,i)=>{const m=line.match(/^(?:Câu\s*)?(\d+)[.)\s:]+([ABCD])$/i);if(m)return [+m[1],m[2].toUpperCase()];return line.split(/[\t;]/).map(v=>v.trim());});try{parseAnswerRows(rows);return {rows};}catch{}throw Error('Đã đọc được QR nhưng chưa nhận dạng cấu trúc đáp án. Hỗ trợ QR JSON edu-answer-key-v1 hoặc bảng đáp án văn bản. Giữ nội dung để kiểm tra, không suy đoán đáp án.');}

export function validateAnswerVariants(ex){if(ex.answerVariants===undefined)return;const entries=Object.entries(ex.answerVariants||{});if(!entries.length||entries.length>64||!Array.isArray(ex.questions))throw Error('Bảng mã đề không hợp lệ.');for(const [code,qs]of entries){if(!/^\d{3,4}$/.test(code)||!Array.isArray(qs)||qs.length!==ex.questions.length||qs.some((q,i)=>q.id!==ex.questions[i].id||q.type!==ex.questions[i].type||!Number.isFinite(q.points)||Math.abs(q.points-ex.questions[i].points)>.001)||Math.abs(qs.reduce((n,q)=>n+q.points,0)-10)>.001)throw Error('Các mã đề cần cùng số câu, loại câu và thang điểm 10.');}}

export function answersMatch(expected,actual,type){const norm=v=>String(v??'').normalize('NFKC').replace(/[−–—﹣－]/g,'-').trim().toLowerCase().replace(/\s+/g,' ').replace(/\s*,\s*/g,',').replace(/,/g,'.'),a=norm(expected),b=norm(actual),numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;if(type==='short'&&numeric.test(a)&&numeric.test(b))return Math.abs(Number(a)-Number(b))<=1e-9;return a===b;}
export function answersMatchQuestion(question,expected,actual){
 // Quy về cùng một lựa chọn: chữ cái A-D hoặc nội dung phương án.
 // Chấp nhận cả dữ liệu cũ lưu chữ cái lẫn dữ liệu lưu nguyên nội dung.
 if(question?.type!=='mcq')return answersMatch(expected,actual,question?.type);
 const letters='ABCD';
 const options=Array.isArray(question.options)?question.options:[];
 const optionText=option=>{
  const value=option&&typeof option==='object'
   ? option.text??option.content??option.value??option.label??''
   : option;
  return String(value??'')
   .replace(/<[^>]*>/g,' ')
   .replace(/^[\s]*[ABCD]\s*[.):：]\s*/i,'')
   .replace(/^[\s]*[-–—•]\s+(?=[^0-9])/,'')
   .replace(/\s+/g,' ').trim();
 };
 const same=(a,b)=>{
  // Đáp án có thể được lưu dưới dạng chữ thường, HTML hoặc TeX trong khi
  // lựa chọn của học sinh chỉ lưu chữ cái A/B/C/D. Chuẩn hóa phần trình bày
  // toán học trước khi ánh xạ nội dung đáp án về đúng phương án.
  const clean=value=>String(value??'').normalize('NFKC')
   .replace(/<[^>]*>/g,' ')
   .replace(/\\[()[\]]/g,'')
   .replace(/\\(?:displaystyle|textstyle|left|right|mathrm|mathbf|mathit|operatorname)\b/g,'')
   .replace(/\\(?:,|;|!|quad|qquad)/g,' ')
   .replace(/\\(?:cdot|times)/g,'*')
   .replace(/\\(?:leq|le)/g,'≤').replace(/\\(?:geq|ge)/g,'≥')
   .replace(/\\(?:neq|ne)/g,'≠')
   .replace(/[−–—﹣－]/g,'-')
   .replace(/\s*,\s*/g,',')
   .replace(/\s*([+\-=*/<>≤≥≠])\s*/g,'$1')
   .replace(/\s+/g,' ')
   .replace(/^\s*\$+|\$+\s*$/g,'')
   .trim().toLowerCase();
  const x=clean(a),y=clean(b);
  return !!x&&x.replace(/\s*;\s*/g,';')===y.replace(/\s*;\s*/g,';');
 };
 const resolve=value=>{
  const raw=String(value??'').trim();
  if(!raw)return null;
  const labeled=raw.match(/^([ABCD])\s*[.):：-]\s*(.+)$/i);
  if(/^[ABCD]$/i.test(raw))return {letter:raw.toUpperCase(),text:optionText(options[letters.indexOf(raw.toUpperCase())])};
  if(labeled){
   const letter=labeled[1].toUpperCase(),text=optionText(options[letters.indexOf(letter)]);
   if(!labeled[2]||!text||same(labeled[2],text))return {letter,text};
   // Nếu nội dung đi kèm nhãn không khớp, vẫn thử tìm theo nội dung thực.
  }
  const index=options.findIndex(option=>same(optionText(option),raw));
  if(index>=0)return {letter:letters[index],text:optionText(options[index])};
  return {letter:null,text:raw};
 };
 const actualValue=resolve(actual);
 if(!actualValue)return false;
 return String(expected??'').split('|').some(raw=>{
  const expectedValue=resolve(raw);
  if(!expectedValue)return false;
  if(expectedValue.letter&&actualValue.letter&&expectedValue.letter===actualValue.letter)return true;
  if(expectedValue.text&&actualValue.text&&same(expectedValue.text,actualValue.text))return true;
  // Một phía là chữ cái, phía còn lại là nội dung phương án tương ứng.
  if(expectedValue.letter&&same(optionText(options[letters.indexOf(expectedValue.letter)]),actual))return true;
  if(actualValue.letter&&same(optionText(options[letters.indexOf(actualValue.letter)]),raw))return true;
  return same(expectedValue.text,actualValue.text);
 });
}
export function examCodes(ex){if(!ex||typeof ex!=='object')return [];const files=Object.keys(ex.variantAttachments||{});return [...new Set([...files,...Object.keys(ex.answerVariants||{})])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));}
export function studentExamCode(d,a,sbd){const snapshot=a?.snapshot&&typeof a.snapshot==='object'?a.snapshot:{};const saved=(d.learningAttempts||[]).find(t=>t.assignmentId===a.id&&t.classId===a.classId&&t.sbd===sbd&&t.examCode)||(d.learningSubmissions||[]).find(t=>t.assignmentId===a.id&&t.classId===a.classId&&t.sbd===sbd&&t.examCode);if(saved)return String(saved.examCode);const assigned=a?.studentCodes?.[sbd];if(assigned&&examCodes(snapshot).includes(String(assigned)))return String(assigned);const codes=examCodes(snapshot),requested=String(snapshot.presentation?.code||'101'),base=codes.length&&!codes.includes(requested)?codes[0]:requested;if(codes.length<2||a?.codePolicy==='fixed'||a?.codePolicy!=='automatic'&&Object.keys(snapshot.variantAttachments||{}).length<2)return base;let n=2166136261;for(const c of String(a?.id||'')+'|'+sbd)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return codes[n%codes.length];}
export function studentSnapshot(d,a,sbd){const code=studentExamCode(d,a,sbd),ex=JSON.parse(JSON.stringify(a?.snapshot&&typeof a.snapshot==='object'?a.snapshot:{}));ex.presentation={...(ex.presentation||{}),code};ex.code=code;if(ex.variantAttachments?.[code])ex.attachment=ex.variantAttachments[code];if(Object.keys(ex.variantAttachments||{}).length>1){const v=ex.variantContent?.[code]||{};ex.content=v.content||'';ex.sourceIntro=v.sourceIntro||'';ex.sourceQuestionContent=!!v.sourceQuestionContent;}if(ex.answerVariants?.[code])ex.questions=ex.answerVariants[code];delete ex.variantAttachments;delete ex.answerVariants;delete ex.answerAttachment;delete ex.answerNotes;delete ex.variantAnswerFiles;delete ex.variantAnswerNotes;delete ex.variantContent;delete ex.variantEdits;delete ex.folderImportReport;for(const q of ex.questions||[]){delete q.answer;delete q.tfAnswers;delete q.explanation;}return ex;}
export function validateVariantFiles(ex){if(!ex.variantAttachments)return;const codes=Object.keys(ex.variantAttachments);if(codes.length>64||codes.some(c=>!/^\d{3,4}$/.test(c)||!ex.variantAttachments[c]||typeof ex.variantAttachments[c].name!=='string'))throw Error('File mã đề không hợp lệ.');if(codes.length&&ex.questions?.some(q=>q.type!=='essay')&&codes.some(c=>!ex.answerVariants?.[c]))throw Error('Còn mã đề thiếu đáp án: '+codes.filter(c=>!ex.answerVariants?.[c]).join(', '));}
export function resolveSheetStudent(students,raw){raw=String(raw||'').trim();if(!/^\d{1,12}$/.test(raw))return;const norm=v=>String(v).replace(/^0+(?=\d)/,''),matches=students.filter(s=>{const m=String(s.sbd||'').match(/^[^\d]*(\d+)$/);return m&&norm(m[1])===norm(raw);});return matches.length===1?matches[0]:undefined;}


export function assignmentSource(d,a){
 const ids=[...new Set([a.examId,...(a.examIds||[])])];
 const exams=ids.map(id=>d.learningExams.find(e=>e.id===id&&!e.archivedAt));
 if(exams.some(e=>!e))throw Error('Không tìm thấy đủ các đề đã chọn.');
 const base=JSON.parse(JSON.stringify(exams[0]));const grades=[...new Set(exams.map(e=>schoolGrade(e.grade)).filter(Boolean))];if(grades.length>1)throw Error('Các mã đề ghép phải cùng khối lớp.');if(grades.length)base.grade=grades[0];if(exams.length===1)return base;
 const variants={},files={},contents={};
 for(const ex of exams){validateVariantFiles(ex);const codes=examCodes(ex);for(const code of codes.length?codes:[String(ex.code||ex.presentation?.code||'101')]){
 if(variants[code])throw Error('Trùng mã đề '+code+'. Hãy đổi mã trước khi giao.');
 const qs=ex.answerVariants?.[code]||ex.questions;
 if(!Array.isArray(qs)||qs.length!==base.questions.length||qs.some((q,i)=>q.type!==base.questions[i].type||Math.abs(q.points-base.questions[i].points)>.001))throw Error('Các mã đề cần cùng số câu, thứ tự loại câu và thang điểm.');
 variants[code]=qs.map((q,i)=>({...q,id:base.questions[i].id}));
 const file=ex.variantAttachments?.[code]||ex.attachment;if(file)files[code]=file;
 contents[code]=ex.variantContent?.[code]||{content:ex.content||'',sourceIntro:ex.sourceIntro||'',sourceQuestionContent:!!ex.sourceQuestionContent};
 }}
 base.answerVariants=variants;base.variantAttachments=files;base.variantContent=contents;return base;
}


export function schoolGrade(value){const match=String(value??'').trim().match(/^(?:khối\s*|lớp\s*)?(1[0-2]|[1-9])$/i);return match?match[1]:'';}
export function classGrade(c){const explicit=schoolGrade(c?.grade);if(explicit)return explicit;const infer=value=>{const text=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return text.match(/(?:^|\s)(?:lop\s*|khoi\s*)?(1[0-2]|[1-9])(?=[a-z]|\b)/)?.[1]||'';};const named=infer(c?.name);if(named)return named;const grades=[...new Set((c?.students||[]).map(s=>infer(s.schoolClass)).filter(Boolean))];return grades.length===1?grades[0]:'';}
export function examMatchesClass(ex,c){const grade=schoolGrade(ex?.grade),target=classGrade(c);return !grade||!!target&&grade===target;}
