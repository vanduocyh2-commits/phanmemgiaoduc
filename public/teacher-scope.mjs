// Force source deployment to publish the updated teacher-scope browser module.
import {classGrade,examCodes} from '../teacher-tools.mjs';
export function examInTeacherClass(exam,course){if(!course)return true;const source=exam.classId||exam.sourceClassId;if(source)return source===course.id;const grade=classGrade(course);return !exam.grade||!grade||String(exam.grade)===grade;}
export function assignmentExamScopeClassIds(classes=[],selectedClassId=''){
 const available=Array.isArray(classes)?classes:[];
 const selected=String(selectedClassId||'');
 if(selected)return available.some(course=>String(course?.id||'')===selected)?[selected]:[];
 return available.map(course=>String(course?.id||'')).filter(Boolean);
}
export function examsForTeacherScope(exams=[],classes=[],selectedClassId=''){
 const available=Array.isArray(classes)?classes:[];
 const selected=String(selectedClassId||'');
 const scopedClasses=selected?available.filter(course=>String(course?.id||'')===selected):available;
 if(selected&&!scopedClasses.length)return [];
 return (Array.isArray(exams)?exams:[]).filter(exam=>!exam?.archivedAt&&scopedClasses.some(course=>examInTeacherClass(exam,course)));
}
export function examsForAssignmentClasses(exams=[],classes=[],selectedClassIds=[]){
 const selectedIds=new Set((Array.isArray(selectedClassIds)?selectedClassIds:[]).map(id=>String(id||'')).filter(Boolean));
 if(!selectedIds.size)return [];
 const selectedClasses=(Array.isArray(classes)?classes:[]).filter(course=>selectedIds.has(String(course?.id||'')));
 if(!selectedClasses.length)return [];
 return (Array.isArray(exams)?exams:[]).filter(exam=>!exam?.archivedAt&&selectedClasses.some(course=>examInTeacherClass(exam,course)));
}
export function teacherTabStatistics({classes=[],exams=[],assignments=[],submissions=[],plans=[],reports=[]},classId='',username=''){
 const selected=classes.filter(c=>!classId||c.id===classId),ids=new Set(selected.map(c=>c.id)),course=classId?selected[0]:null,bank=exams.filter(e=>!e.archivedAt&&(!username||e.owner===username)&&examInTeacherClass(e,course)),given=assignments.filter(a=>!a.archivedAt&&ids.has(a.classId));
 const submitted=submissions.filter(s=>ids.has(s.classId)&&given.some(a=>a.id===s.assignmentId));return {students:selected.reduce((n,c)=>n+(c.students||[]).length,0),author:bank.length,assign:given.length,grade:submitted.filter(s=>s.status!=='graded').length,reports:reports.filter(r=>ids.has(r.classId)&&r.status!=='resolved').length,lessons:plans.filter(p=>(!username||p.owner===username)&&(!classId||p.classId===classId)).length,mixing:bank.filter(e=>examCodes(e).length>1).length};
}

export function teacherMonthKey(value){
 if(value===null||value===undefined||value==='')return '';
 if(value instanceof Date)return Number.isNaN(value.getTime())?'':value.getFullYear()+'-'+String(value.getMonth()+1).padStart(2,'0');
 const raw=String(value).trim();
 let m=raw.match(/^(\d{4})-(\d{1,2})$/);
 if(m){const month=Number(m[2]);return month>=1&&month<=12?m[1]+'-'+String(month).padStart(2,'0'):'';}
 m=raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
 if(m){const month=Number(m[2]),day=Number(m[3]);return month>=1&&month<=12&&day>=1&&day<=31?m[1]+'-'+String(month).padStart(2,'0'):'';}
 m=raw.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
 if(m){const month=Number(m[2]),day=Number(m[1]);return month>=1&&month<=12&&day>=1&&day<=31?m[3]+'-'+String(month).padStart(2,'0'):'';}
 const date=new Date(raw);
 return Number.isNaN(date.getTime())?'':date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
}
export function teacherAssignmentDeliveryDate(assignment={}){return assignment?.assignedAt||assignment?.createdAt||assignment?.assigned_at||assignment?.created_at||'';}
export function teacherMonthlyTabStatistics({classes=[],exams=[],assignments=[],submissions=[],plans=[],reports=[]},month,classId='',username=''){
 const inMonth=value=>teacherMonthKey(value)===month;
 // Count exams in the month they were last saved; legacy records fall back to creation time.
 const monthExams=exams.filter(e=>inMonth(e.updatedAt||e.createdAt||e.updated_at||e.created_at));
 // A delivery belongs to its creation month, never its scheduled start or due date.
 const monthAssignments=assignments.filter(a=>inMonth(teacherAssignmentDeliveryDate(a)));
 // Submission workload belongs to the student's submission month, even for older assignments.
 const monthSubmissions=submissions.filter(s=>inMonth(s.submittedAt||s.gradedAt||s.submitted_at||s.graded_at));
 const monthPlans=plans.filter(p=>inMonth(p.updatedAt||p.createdAt||p.date));
 const monthReports=reports.filter(r=>inMonth(r.createdAt||r.created_at));
 const counts=teacherTabStatistics({classes,exams:monthExams,assignments:monthAssignments,submissions:monthSubmissions,plans:monthPlans,reports:monthReports},classId,username);
 const scopedClasses=classes.filter(c=>!classId||c.id===classId),classIds=new Set(scopedClasses.map(c=>c.id));
 const activeAssignmentIds=new Set(assignments.filter(a=>!a.archivedAt&&classIds.has(a.classId)).map(a=>a.id));
 counts.grade=monthSubmissions.filter(s=>classIds.has(s.classId)&&activeAssignmentIds.has(s.assignmentId)&&s.status!=='graded').length;
 counts.practice=monthAssignments.filter(a=>a.lessonPractice||a.practiceSetId||a.sequenceId||a.dailySequenceId).length;
 return counts;
}

export async function openAssignmentExamPreview({doc=globalThis.document,ids=[],source='bank'}){
 const win=doc?.defaultView;if(!win||!Array.isArray(ids)||!ids.length)return;
 win.app?.closeSubjectModal?.();const modal=doc.createElement('div');modal.id='subject-edit-modal';modal.className='qcard-modal';
 modal.innerHTML='<section class="qcard-dialog" style="max-width:1200px;width:100%"><div class="ts-row"><h3>Xem đề trước khi giao</h3><button type="button" class="ts-btn ts-secondary" data-preview-close>Đóng</button></div><p data-preview-status class="ts-help" role="status">Đang lấy đề đã lưu…</p><div class="ts-row"><label>Bộ đề<select data-preview-exam class="ts-input"></select></label><label>Mã đề<select data-preview-code class="ts-input"></select></label></div><div data-preview-content></div><div class="ts-row"><button type="button" class="ts-btn" data-preview-reuse disabled>Chọn lớp khác để giao</button><button type="button" class="ts-btn ts-secondary" data-preview-back>Trở lại</button></div></section>';
 doc.body.append(modal);const $=s=>modal.querySelector(s),status=$('[data-preview-status]'),examSelect=$('[data-preview-exam]'),codeSelect=$('[data-preview-code]'),content=$('[data-preview-content]'),reuse=$('[data-preview-reuse]');let entries=[],generation=0;if(source==='assignment')reuse.textContent='Xem đề gốc để giao lớp khác';
 const close=()=>{generation++;modal.remove();doc.removeEventListener('keydown',key);},key=e=>{if(e.key==='Escape')close();};doc.addEventListener('keydown',key);
 $('[data-preview-close]').onclick=close;$('[data-preview-back]').onclick=close;
 const addOption=(select,value,label)=>{const o=doc.createElement('option');o.value=value;o.textContent=label;select.append(o);};
 async function render(){const entry=entries[Number(examSelect.value)||0];if(!entry)return;const ex=entry.exam,code=codeSelect.value,ticket=++generation,file=ex.variantAttachments?.[code]||ex.attachment,questions=ex.answerVariants?.[code]||ex.questions||[];content.replaceChildren();status.textContent=(source==='assignment'?'Đang xem bản đề đã giao. ':'Đang xem đề trong ngân hàng. ')+(ex.title||'Chưa đặt tên')+' · Mã '+code+'. Chưa giao thêm bài.';
  try{if(file){if(file.url){const u=new URL(file.url);if(!['http:','https:'].includes(u.protocol))throw Error('Đường link đề không hợp lệ.');const a=doc.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.className='ts-btn ts-secondary';a.textContent='Mở file đề: '+(file.name||'Mã '+code);content.append(a);}
    else if(file.type==='application/pdf'||/\.pdf$/i.test(file.name||'')){if(!win.PortalFiles?.inlinePdf)throw Error('Chưa tải được bộ xem PDF.');content.innerHTML=win.PortalFiles.inlinePdf(file);}
    else if(/\.docx$/i.test(file.name||'')){const {wordAttachment}=await import('/word-preview.mjs');if(!modal.isConnected||ticket!==generation)return;content.innerHTML=wordAttachment(file,win.PortalFiles.get);}
    else content.innerHTML=win.PortalFiles.render(file,'Mở / tải file đề');
   }else if(typeof win.TS?.paperHTML==='function'){const variant={...ex,...(ex.variantContent?.[code]||{}),questions,presentation:{...ex.presentation,code}};content.innerHTML=win.TS.paperHTML(variant,false);}else throw Error('Chưa mở được nội dung đề.');
   if(questions.length){const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='Đáp án / hướng dẫn dành cho giáo viên';details.append(summary);questions.forEach((q,i)=>{const p=doc.createElement('p');p.textContent='Câu '+(i+1)+': '+(q.tfAnswers?.length?q.tfAnswers.join(', '):q.answer||'Giáo viên chấm tự luận');details.append(p);});content.append(details);}
  }catch(e){if(modal.isConnected&&ticket===generation)content.textContent=e.message;}
 }
 function selectExam(){const entry=entries[Number(examSelect.value)||0];if(!entry)return;codeSelect.replaceChildren();const codes=examCodes(entry.exam);for(const code of codes.length?codes:[String(entry.exam.code||entry.exam.presentation?.code||'101')])addOption(codeSelect,code,'Mã '+code);reuse.disabled=false;render();}
 examSelect.onchange=selectExam;codeSelect.onchange=render;
 reuse.onclick=()=>{const selector=doc.getElementById('as-exam'),entry=entries[Number(examSelect.value)||0];if(!selector||!entry){status.textContent='Mở phần Quản trị giao bài để chọn lớp nhận.';return;}const wanted=source==='assignment'?entry.bankIds:ids,options=[...selector.options];if(!wanted.length||wanted.some(id=>!options.some(o=>o.value===id))){status.textContent='Đề gốc không còn trong danh sách đang chọn. Xem lại bộ lọc lớp / khối hoặc chọn đề từ thư viện.';return;}if(source==='assignment'){close();return openAssignmentExamPreview({doc,ids:wanted,source:'bank'});}for(const option of options)option.selected=wanted.includes(option.value);selector.dispatchEvent(new win.Event('change',{bubbles:true}));close();doc.getElementById('as-class')?.focus();};
 try{const response=await win.fetch('/api/state',{cache:'no-store'});if(!response.ok)throw Error('Không lấy được đề. Kiểm tra đăng nhập rồi thử lại.');const data=await response.json(),view=data.view;if(!modal.isConnected)return;
  entries=source==='assignment'?ids.map(id=>{const a=view?.assignments?.find(a=>a.id===id);return a?.snapshot?{exam:a.snapshot,bankIds:[...new Set([a.examId,...(a.examIds||[])].filter(Boolean))]}:null;}).filter(Boolean):ids.map(id=>{const exam=view?.learningExams?.find(e=>e.id===id&&!e.archivedAt);return exam?{exam,bankIds:[id]}:null;}).filter(Boolean);
  if(!entries.length)throw Error('Không tìm thấy đề đã chọn hoặc tài khoản không có quyền xem.');entries.forEach((entry,i)=>addOption(examSelect,String(i),entry.exam.title||'Bộ đề '+(i+1)));selectExam();
 }catch(e){if(modal.isConnected)status.textContent=e.message;}
 return {modal,close};
}
export function installAssignmentExamPreview(doc=globalThis.document){
 if(!doc?.documentElement||doc.__assignmentExamPreviewInstalled)return;doc.__assignmentExamPreviewInstalled=true;
 function decorate(){const select=doc.getElementById('as-exam');if(select&&!select.parentElement.querySelector('[data-preview-selected-exam]')){const controls=doc.createElement('div');controls.className='ts-row';controls.style.marginTop='8px';const button=doc.createElement('button');button.type='button';button.className='ts-btn ts-secondary';button.dataset.previewSelectedExam='';const update=()=>{const count=select.selectedOptions.length;button.disabled=!count;button.textContent=count>1?'Xem '+count+' đề đã chọn':'Xem đề đã chọn';};button.onclick=e=>{e.preventDefault();e.stopPropagation();return openAssignmentExamPreview({doc,ids:[...select.selectedOptions].map(o=>o.value)});};select.addEventListener('change',update);controls.append(button);select.after(controls);update();}
  for(const row of doc.querySelectorAll('[data-assignment-class]')){if(row.querySelector('[data-preview-assigned-exam]'))continue;const action=[...row.querySelectorAll('button[onclick]')].find(b=>/^TS\.assignmentDistribution\('/.test(b.getAttribute('onclick')||'')),id=action?.getAttribute('onclick')?.match(/^TS\.assignmentDistribution\('([^']+)'\)$/)?.[1];if(!id)continue;const button=doc.createElement('button');button.type='button';button.className='ts-btn ts-secondary';button.textContent='Xem đề đã giao';button.dataset.previewAssignedExam='';button.onclick=()=>openAssignmentExamPreview({doc,ids:[id],source:'assignment'});action.before(button);}
 }
 decorate();const Observer=doc.defaultView?.MutationObserver;if(!Observer)return;let scheduled=false;new Observer(()=>{if(scheduled)return;scheduled=true;const run=()=>{scheduled=false;decorate();};if(doc.defaultView.requestAnimationFrame)doc.defaultView.requestAnimationFrame(run);else queueMicrotask(run);}).observe(doc.documentElement,{childList:true,subtree:true});
}
installAssignmentExamPreview();
