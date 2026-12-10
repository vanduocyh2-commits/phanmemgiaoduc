import {zip} from './tax-export.mjs';
import {collectible,received,outstanding,recalculateTuition,monthIndex,sessionsInMonth} from './tuition.mjs';
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const num=v=>typeof v!=='boolean'&&v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=10;
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
const upper=v=>String(v||'').toLocaleUpperCase('vi-VN');
const col=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s};
export const reportFilename=(kind,classes,period='')=>{const names=[...new Set(classes.map(c=>String(c.name).replace(/^lớp\s*/i,'')))],label=(names.length===1?'LOP_':'CAC_LOP_')+names.slice(0,5).join('_')+(names.length>5?'_VA_'+(names.length-5)+'_LOP_KHAC':'');return norm((kind==='fees'?'BANG_HOC_PHI_':'BANG_DIEM_')+label+(period?'_'+period:'')).toUpperCase().replace(/[^A-Z0-9]+/g,'_').slice(0,190)+'.xlsx'};

function isoDay(value){
 const text=String(value||'').trim();if(/^\d{4}-\d{2}-\d{2}/.test(text))return text.slice(0,10);
 const match=text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
 return match?match[3]+'-'+String(match[2]).padStart(2,'0')+'-'+String(match[1]).padStart(2,'0'):'';
}
function monthWindow(month){
 const match=String(month||'').match(/(\d{1,2})\/(\d{4})$/);if(!match)throw Error('Tháng báo cáo không hợp lệ.');
 const monthNo=Number(match[1]),year=Number(match[2]);if(monthNo<1||monthNo>12)throw Error('Tháng báo cáo không hợp lệ.');
 return {start:year+'-'+String(monthNo).padStart(2,'0')+'-01',end:year+'-'+String(monthNo).padStart(2,'0')+'-'+String(new Date(Date.UTC(year,monthNo,0)).getUTCDate()).padStart(2,'0')};
}
function archivedStudentActiveInMonth(archives,student,month){
 const {start,end}=monthWindow(month),events=[];
 for(const archive of archives){
  if(Array.isArray(archive.statusHistory)&&archive.statusHistory.length)events.push(...archive.statusHistory.filter(event=>['active','inactive'].includes(event.status)&&isoDay(event.effectiveDate)).map(event=>({status:event.status,date:isoDay(event.effectiveDate),recordedAt:event.recordedAt||''})));
  else{
   const leave=isoDay(archive.leaveEffectiveDate||archive.archivedAt);if(leave)events.push({status:'inactive',date:leave,recordedAt:archive.archivedAt||''});
   const restored=isoDay(archive.restoreEffectiveDate||archive.restoredAt);if(archive.restoredAt&&restored)events.push({status:'active',date:restored,recordedAt:archive.restoredAt||''});
  }
  if(archive.restoredAt&&!archive.statusHistory?.some(event=>event.status==='active')){const restored=isoDay(archive.restoreEffectiveDate||archive.restoredAt);if(restored)events.push({status:'active',date:restored,recordedAt:archive.restoredAt||''});}
 }
 events.sort((a,b)=>a.date.localeCompare(b.date)||String(a.recordedAt).localeCompare(String(b.recordedAt)));
 let active=true,activeFrom=isoDay(student?.enrolledAt)||'0001-01-01',overlap=false;
 for(const event of events){
  if(event.status==='inactive'){
   if(active&&activeFrom<=end&&event.date>start)overlap=true;
   active=false;
  }else{
   active=true;activeFrom=event.date;
  }
 }
 if(active&&activeFrom<=end)overlap=true;
 return overlap;
}
function studentsActiveInMonth(d,c,month){
 const archives=(d.archivedStudents||[]).filter(a=>a.classId===c.id&&a.student?.sbd).reduce((map,a)=>{const key=String(a.student.sbd);if(!map.has(key))map.set(key,[]);map.get(key).push(a);return map;},new Map());
 const current=new Map((c.students||[]).map(student=>[String(student.sbd),student])),rows=(c.students||[]).filter(student=>{const history=archives.get(String(student.sbd));return !history||archivedStudentActiveInMonth(history,student,month)});
 for(const [sbd,history] of archives){
  const activeStudent=current.get(sbd),latest=history.slice().sort((a,b)=>String(b.archivedAt||'').localeCompare(String(a.archivedAt||'')))[0],snapshot=activeStudent||latest.student;
  if(!activeStudent&&archivedStudentActiveInMonth(history,snapshot,month))rows.push(snapshot);
 }
 return rows;
}

export const reportStyles=`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0&quot; đ&quot;"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Times New Roman"/><color rgb="FF1F2937"/></font><font><b/><sz val="16"/><name val="Times New Roman"/><color rgb="FF115E59"/></font><font><i/><sz val="11"/><name val="Times New Roman"/><color rgb="FF64748B"/></font><font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF115E59"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0FDFA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="thin"><color rgb="FFD1D5DB"/></top><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
function sheetXML(sheet){const n=sheet.headers.length,last=col(n-1),cell=(row,i,value,style=0)=>typeof value==='number'&&Number.isFinite(value)?`<c r="${col(i)}${row}" s="${style}"><v>${value}</v></c>`:`<c r="${col(i)}${row}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;const top=[`<row r="1" ht="34" customHeight="1">${cell(1,0,sheet.title,1)}</row>`,`<row r="2" ht="26" customHeight="1">${cell(2,0,sheet.subtitle,2)}</row>`,`<row r="3" ht="22" customHeight="1">${cell(3,0,(sheet.countLabel||'SỐ HỌC SINH')+': '+sheet.rows.length+' · NGÀY XUẤT: '+new Date().toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),2)}</row>`,`<row r="5" ht="66" customHeight="1">${sheet.headers.map((h,i)=>cell(5,i,upper(h),3)).join('')}</row>`];const rows=sheet.rows.map((r,index)=>`<row r="${index+6}" ht="30" customHeight="1">${r.map((v,i)=>cell(index+6,i,v,sheet.money?.includes(i)?4:sheet.scores?.includes(i)?5:i===0||i===1?6:index%2?9:0)).join('')}</row>`);const end=6+sheet.rows.length;if(sheet.totals)rows.push(`<row r="${end}" ht="30" customHeight="1">${sheet.totals.map((v,i)=>cell(end,i,v,sheet.money?.includes(i)?7:8)).join('')}</row>`);const bottom=sheet.totals?end:Math.max(5,end-1);return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${bottom}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="3" ySplit="5" topLeftCell="D6" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>${sheet.headers.map((h,i)=>`<col min="${i+1}" max="${i+1}" width="${sheet.widths?.[i]|| (i===0?6:i===1?18:i===2?32:18)}" customWidth="1"/>`).join('')}</cols><sheetData>${top.join('')}${rows.join('')}</sheetData><autoFilter ref="A5:${last}${Math.max(5,end-1)}"/><mergeCells count="3">${[1,2,3].map(r=>`<mergeCell ref="A${r}:${last}${r}"/>`).join('')}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="${n>12?8:9}" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;}
export function styledWorkbook(sheets){if(!sheets.length)throw Error('Không có lớp để xuất.');if(sheets.reduce((n,s)=>n+s.rows.length*s.headers.length,0)>300000)throw Error('Bảng quá lớn, chọn ít lớp hơn.');const used=new Set();for(const sheet of sheets){let base=upper(sheet.name).replace(/[\[\]*?:/\\]/g,' ').slice(0,31)||'LOP',name=base,i=1;while(used.has(name))name=base.slice(0,25)+' ('+(++i)+')';used.add(name);sheet.sheetName=name;}const entries=[['[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],['_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],['xl/workbook.xml',`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.sheetName)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><definedNames>${sheets.map((s,i)=>`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xml(s.sheetName.replace(/'/g,"''"))}'!$5:$5</definedName>`).join('')}</definedNames></workbook>`],['xl/_rels/workbook.xml.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],['xl/styles.xml',reportStyles]];sheets.forEach((s,i)=>entries.push([`xl/worksheets/sheet${i+1}.xml`,sheetXML(s)]));return zip(entries);}
export function buildClassReport(d,m,{kind,classIds,month,query='',status='ALL',assignmentId,attemptMode='highest',attemptNo=1,studentSbd,publishedMonths=[]}={}){const familyClass=Array.isArray(classIds)&&classIds.length===1?(d.classes||[]).find(c=>c.id===classIds[0]):null;const familyFeeAccess=['parent','student'].includes(m?.role)&&kind==='fees'&&!!familyClass&&familyClass.id===m.cid&&familyClass.students?.some(student=>String(student.sbd)===String(m.sbd))&&String(studentSbd||'')===String(m.sbd||'')&&Array.isArray(publishedMonths)&&publishedMonths.includes(month);if(!m||(!['admin','teacher'].includes(m.role)&&!familyFeeAccess)||kind==='fees'&&m.role!=='admin'&&!familyFeeAccess)throw Error('Không có quyền xuất báo cáo này.');if(!['fees','grades'].includes(kind)||!Array.isArray(classIds)||!classIds.length||classIds.length>500||new Set(classIds).size!==classIds.length)throw Error('Chọn lớp và loại báo cáo hợp lệ.');const classes=classIds.map(id=>d.classes.find(c=>c.id===id));if(classes.some(c=>!c))throw Error('Không tìm thấy lớp.');for(const c of classes)if(m.role==='teacher'&&c.teacherId!==m.account?.id&&!d.assignments.some(a=>a.classId===c.id&&a.createdBy===m.username))throw Error('Không có quyền xuất điểm lớp này.');if(kind==='fees')monthIndex(month);if(typeof query!=='string'||query.length>200||!['ALL','paid','unpaid','overdue'].includes(status))throw Error('Bộ lọc báo cáo không hợp lệ.');const sheets=[];for(const c of classes){if(kind==='fees'){const money=[4,5,6,7,8,9,10,11,12,15,16,18],rows=[];for(const original of studentsActiveInMonth(d,c,month).filter(student=>!studentSbd||String(student.sbd)===String(studentSbd))){const s=JSON.parse(JSON.stringify(original));s.fees=s.fees||{};s.fees[month]=s.fees[month]||{amount:Number(s.feeAmount)||0,status:s.feeStatus||'Chưa đóng'};recalculateTuition(s);const r=s.fees[month],a=r.calculation||{},waived=a.discountType==='waiver'&&r.amount===0;if(query&&!norm(s.name+' '+s.sbd).includes(norm(query)))continue;if(status==='paid'&&r.status!=='Đã đóng'||status==='unpaid'&&(r.transferredTo||r.status==='Đã đóng')||status==='overdue'&&(r.transferredTo||r.status!=='Quá hạn'))continue;rows.push([rows.length+1,String(s.sbd),s.name,a.sessions??'',a.netTuition??a.tuition??'',waived?0:a.photo??'',waived?0:a.otherFee??'',waived?0:a.arrears??'',collectible(r),received(r),outstanding(r),r.creditApplied||0,r.creditRemaining||0,r.transferredTo?'Chuyển nợ sang '+r.transferredTo:waived?'Miễn tháng này':r.resetToDefault?'Mặc định 0':r.status,r.paymentNote||'',a.rate??'',a.discount??'',a.otherLabel||'',r.amount,r.paymentDate||'']);}const totals=Array(20).fill('');totals[2]='TỔNG CỘNG';for(const i of money)totals[i]=rows.reduce((n,r)=>n+(typeof r[i]==='number'?r[i]:0),0);const compact=rows.map(r=>[r[0],r[1],r[2],r[3],r[8],r[9],r[10],r[13],r[14]]),compactTotals=Array(9).fill('');compactTotals[2]='TỔNG CỘNG';for(const i of [4,5,6])compactTotals[i]=compact.reduce((n,r)=>n+r[i],0);sheets.push({name:c.name,title:upper('BẢNG HỌC PHÍ - LỚP '+c.name.replace(/^lớp\s*/i,'')),subtitle:upper(month||'')+' · ĐƠN VỊ: ĐỒNG',headers:['STT','SBD','Họ và tên','Số buổi','Phải thu','Đã nộp','Còn thiếu','Trạng thái','Ghi chú'],rows:compact,money:[4,5,6],totals:compactTotals,widths:[6,16,30,9,18,18,18,20,30]});sheets.push({name:'CT '+c.name,title:upper('CHI TIẾT HỌC PHÍ - LỚP '+c.name.replace(/^lớp\s*/i,'')),subtitle:upper(month||'')+' · ĐƠN VỊ: ĐỒNG',headers:['STT','SBD','Họ và tên','Số buổi','Tiền học sau giảm','Phô tô','Khoản khác','Nợ cũ','Phải thu sau trừ dư','Đã nộp','Còn thiếu','Dư trước đã trừ','Dư chuyển sau','Trạng thái','Ghi chú','Đơn giá / buổi','Tiền giảm','Tên khoản khác','Tổng hóa đơn','Ngày thanh toán'],rows,money,totals,widths:[6,16,30,9,18,16,16,16,19,17,17,17,17,22,34,17,17,24,19,20]});}else{const allowed=a=>m.role==='admin'||c.teacherId===m.account?.id||a.createdBy===m.username;const assignments=d.assignments.filter(a=>a.classId===c.id&&allowed(a)&&(!assignmentId||a.id===assignmentId)),ids=new Set(assignments.map(a=>a.id));if(assignmentId&&!ids.has(assignmentId))throw Error('Bài giao không thuộc lớp hoặc ngoài quyền xuất.');const manual=!assignmentId&&(m.role==='admin'||c.teacherId===m.account?.id)?d.gradeBook.filter(g=>g.classId===c.id&&g.source!=='learning'&&!String(g.id).startsWith('learning_')):[];const keys=[...new Set(manual.map(g=>g.title+' · '+(g.date||'')))];const headings=[...assignments.map(a=>a.snapshot.title+(a.createdAt?' · '+new Date(a.createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'')),...keys];const selectedAttemptMode=['highest','latest','specific'].includes(attemptMode)?attemptMode:'highest',requestedAttempt=Number(attemptNo);if(selectedAttemptMode==='specific'&&(!Number.isInteger(requestedAttempt)||requestedAttempt<1||requestedAttempt>1000))throw Error('Lượt làm cần xuất không hợp lệ.');const rows=c.students.map((s,index)=>{const scores=[...assignments.map(a=>{const values=d.learningSubmissions.filter(r=>r.assignmentId===a.id&&r.sbd===s.sbd&&r.classId===c.id&&r.status==='graded'&&num(r.score));if(!values.length)return '';if(selectedAttemptMode==='specific'){const chosen=values.find(r=>Number(r.attemptNo||1)===requestedAttempt);return chosen?Number(chosen.score):'';}if(selectedAttemptMode==='latest'){const chosen=[...values].sort((x,y)=>String(y.submittedAt||'').localeCompare(String(x.submittedAt||''))||Number(y.attemptNo||0)-Number(x.attemptNo||0))[0];return Number(chosen.score);}return Math.max(...values.map(r=>Number(r.score)));}),...keys.map(key=>{const r=manual.filter(g=>g.sbd===s.sbd&&g.title+' · '+(g.date||'')===key).at(-1);return num(r?.score)?Number(r.score):''})];const actual=scores.filter(v=>typeof v==='number');return [index+1,String(s.sbd),s.name,...scores,actual.length?Math.round(actual.reduce((a,b)=>a+b,0)/actual.length*100)/100:'']});sheets.push({name:c.name,title:upper('BẢNG ĐIỂM - LỚP '+c.name.replace(/^lớp\s*/i,'')),subtitle:(selectedAttemptMode==='highest'?'ĐIỂM CAO NHẤT MỖI BÀI':selectedAttemptMode==='latest'?'ĐIỂM LẦN LÀM CUỐI':'ĐIỂM THEO LƯỢT '+requestedAttempt)+' · THANG ĐIỂM 10',headers:['STT','SBD','Họ và tên',...headings,'Điểm trung bình'],rows,scores:Array.from({length:headings.length+1},(_,i)=>i+3)});const subs=d.learningSubmissions.filter(r=>r.classId===c.id&&ids.has(r.assignmentId));const detail=subs.map((r,index)=>{const a=assignments.find(a=>a.id===r.assignmentId),questions=a.snapshot.answerVariants?.[r.examCode]||a.snapshot.questions||[],sum=type=>(r.details||[]).filter(row=>(questions.find(q=>q.id===row.qid)?.type==='essay')===type).reduce((n,row)=>n+(Number(row.points)||0),0);return [index+1,String(r.sbd),r.name||c.students.find(p=>p.sbd===r.sbd)?.name||'',a.snapshot.title,r.attemptNo||1,sum(false),sum(true),r.status==='graded'?r.score:'',r.status==='graded'?'Đã chấm':'Chờ giáo viên chấm',r.submittedAt?new Date(r.submittedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'']});sheets.push({name:'BÀI NỘP '+c.name,title:upper('CHI TIẾT BÀI NỘP - LỚP '+c.name),subtitle:'THEO TỪNG LƯỢT LÀM BÀI',countLabel:'SỐ BÀI NỘP',headers:['STT','SBD','Họ và tên','Bài kiểm tra','Lượt','Điểm TN / đề xuất','Điểm tự luận','Tổng điểm đã duyệt','Trạng thái','Ngày giờ nộp'],rows:detail,scores:[5,6,7],widths:[6,16,30,34,9,17,17,19,26,24]});const answers=subs.flatMap(r=>(r.details||[]).map((q,i)=>[String(r.sbd),r.name||'',assignments.find(a=>a.id===r.assignmentId)?.snapshot.title||'',r.attemptNo||1,i+1,String(q.answer||'').slice(0,32700),q.points??'',q.comment||'']));sheets.push({name:'TRẢ LỜI '+c.name,title:upper('CHI TIẾT CÂU TRẢ LỜI - LỚP '+c.name),subtitle:'BÀI LÀM ĐÃ LƯU CỦA HỌC SINH',countLabel:'SỐ DÒNG',headers:['SBD','Họ và tên','Bài kiểm tra','Lượt','Câu','Câu trả lời','Điểm câu / đề xuất','Nhận xét'],rows:answers,scores:[6],widths:[16,30,34,9,9,60,20,40]});}}
return {filename:reportFilename(kind,classes,kind==='fees'?month:''),bytes:styledWorkbook(sheets)};}

export function buildTuitionDetailReport(d, actor, input = {}) {
 const {classIds,month}=input;
 if(actor?.role!=='admin') throw Error('Chỉ quản trị được xuất báo cáo học phí chi tiết.');
 if(!Array.isArray(classIds)||!classIds.length||classIds.length>500||new Set(classIds).size!==classIds.length) throw Error('Chọn lớp hợp lệ để xuất báo cáo.');
 monthIndex(month);
 const classes=classIds.map(id=>(d.classes||[]).find(c=>c.id===id));
 if(classes.some(c=>!c)) throw Error('Không tìm thấy lớp cần xuất.');
 const sheets=[];
 const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))&&Number.isFinite(Date.parse(v+'T00:00:00Z'));
 const dateLabel=v=>{const a=String(v).split('-');return a[2]+'/'+a[1];};
 const statusLabel=r=>!r?'':r.makeup===true?'Học bù':['Có mặt','Vắng','Muộn'].includes(r.status)?r.status:'';
 for(const c of classes){
  const monthlyStudents=studentsActiveInMonth(d,c,month);
  const dates=[...new Set(monthlyStudents.flatMap(s=>(s.attendanceRecords||[]).filter(r=>validDate(r.date)&&(()=>{try{return monthIndex(r.billingMonth||Number(r.date.slice(5,7))+'/'+r.date.slice(0,4))===monthIndex(month)}catch{return false}})()).map(r=>r.date)))].sort();
  const rows=monthlyStudents.map((original,index)=>{
   const s=JSON.parse(JSON.stringify(original));s.fees=s.fees||{};
   if(!s.fees[month])s.fees[month]={amount:Number(s.feeAmount)||0,status:s.feeStatus||'Chưa đóng'};
   recalculateTuition(s);
   const record=s.fees[month]||{},calc=record.calculation||{};
   const latest=new Map();
   for(const r of original.attendanceRecords||[]){
    if(!validDate(r.date)||!dates.includes(r.date))continue;
    const old=latest.get(r.date);
    if(!old||String(r.updatedAt||'')>=String(old.updatedAt||''))latest.set(r.date,r);
   }
   const attended=dates.map(date=>statusLabel(latest.get(date)));
   const sessions=Number.isFinite(Number(calc.sessions))?Number(calc.sessions):sessionsInMonth(s,month);
   const rate=Number(calc.rate)||0;
   const photo=calc.discountType==='waiver'?0:Number(calc.photoCharge??calc.photo??0);
   const tuition=calc.discountType==='waiver'?0:Number(calc.netTuition??calc.tuition??Math.max(0,(Number(record.amount)||0)-photo-(Number(calc.arrears)||0)-(Number(calc.otherFee)||0)));
   const due=collectible(record),paid=received(record),balance=outstanding(record);
   const paymentStatus=due<=0?'Không phát sinh học phí':balance<=0?(paid>0?'Đã nộp đủ':Number(record.creditApplied)>0?'Đã thanh toán bằng tiền dư':'Không phát sinh học phí'):paid>0?'Đã nộp một phần':record.status==='Quá hạn'?'Quá hạn':'Chưa nộp';
   return [index+1,String(s.sbd||''),String(s.name||''),...attended,sessions,rate,photo,tuition,Number(record.creditApplied)||0,Number(calc.arrears)||0,due,paid,balance,paymentStatus,String(record.paymentNote||'')];
  });
  const headers=['STT','SBD','Họ và tên',...dates.map(dateLabel),'Buổi đã học','Số tiền/buổi','Phô tô','Học phí tháng','Nộp dư tháng trước','Nợ thiếu tháng trước','Tổng học phí','Đã nộp','Còn thiếu','Trạng thái nộp','Ghi chú'];
  const base=3+dates.length;
  const money=[base+1,base+2,base+3,base+4,base+5,base+6,base+7,base+8];
  const totals=Array(headers.length).fill('');totals[2]='TỔNG CỘNG';
  for(const i of money)totals[i]=rows.reduce((sum,row)=>sum+(typeof row[i]==='number'?row[i]:0),0);
  const classLabel=String(c.name||'Lớp').replace(/^lớp\s*/i,'');
  const match=String(month).match(/(\d{1,2})\/(\d{4})$/);const monthNo=Number(match?.[1]||0),year=Number(match?.[2]||0);
  const academicYear=monthNo>=9?year+'-'+(year+1):(year-1)+'-'+year;
  sheets.push({name:classLabel,title:upper('BẢNG CHI TIẾT HỌC PHÍ - LỚP '+classLabel),subtitle:upper(month)+' · NĂM HỌC '+academicYear+' · ĐƠN VỊ: ĐỒNG',headers,rows,totals,money,widths:[6,15,28,...dates.map(()=>13),12,16,13,17,19,19,17,28]});
 }
 const period=String(month).replace('/','_');
 return {filename:reportFilename('fees',classes,period).replace('BANG_HOC_PHI_','BAO_CAO_CHI_TIET_HOC_PHI_'),bytes:styledWorkbook(sheets)};
}


// A student/parent can export only the report belonging to the authenticated family account.
// The caller must pass publicView(d, actor), which has already removed unpublished tuition months
// and scoped the roster to the signed-in student.
export function buildFamilyPortalReport(scoped, actor, {period='all'} = {}) {
 if(!actor||!['student','parent'].includes(actor.role)||!actor.cid||!actor.sbd) throw Error('Chỉ học sinh hoặc phụ huynh đã đăng nhập mới được xuất báo cáo cá nhân.');
 const c=(scoped.classes||[]).find(row=>row.id===actor.cid);
 const s=c?.students?.find(row=>row.sbd===actor.sbd);
 if(!c||!s||(c.students||[]).length!==1) throw Error('Không tìm thấy hồ sơ học sinh thuộc tài khoản đang đăng nhập.');
 if(typeof period!=='string'||!['all'].includes(period)&&! /^(month:\d{4}-(0[1-9]|1[0-2])|year:\d{4}|hk1:\d{4}|hk2:\d{4})$/.test(period)) throw Error('Khoảng thời gian xuất báo cáo không hợp lệ.');
 const inPeriod=(date,month)=>{
  if(period==='all')return true;
  if(period.startsWith('month:')){const key=period.slice(6);return (month||String(date||'').slice(0,7).replace('-','-'))===key;}
  const year=Number(period.split(':')[1]),key=month||String(date||'').slice(0,7);
  const m=/^(\d{4})-(\d{2})$/.exec(key);
  if(!m)return false;const y=Number(m[1]),n=Number(m[2]);
  if(period.startsWith('year:'))return y===year&&n>=9||y===year+1&&n<=8;
  if(period.startsWith('hk1:'))return y===year&&n>=9||y===year+1&&n<=1;
  return y===year+1&&n>=2&&n<=6;
 };
 const attendanceMap=new Map();
 for(const row of s.attendanceRecords||[]){
  if(row.recordedRole!=='teacher'||!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date||'')))continue;
  const session=String(row.session||'1'),key=row.date+'|'+session,old=attendanceMap.get(key);
  if(!old||String(row.updatedAt||'')>=String(old.updatedAt||''))attendanceMap.set(key,row);
 }
 const attendance=[...attendanceMap.values()].filter(row=>{
  let month='';try{const idx=monthIndex(row.billingMonth||Number(row.date.slice(5,7))+'/'+row.date.slice(0,4));month=String(Math.floor(idx/12))+'-'+String(idx%12+1).padStart(2,'0');}catch{}
  return inPeriod(row.date,month);
 }).sort((a,b)=>a.date.localeCompare(b.date)||String(a.session||'1').localeCompare(String(b.session||'1')));
 const fees=Object.entries(s.fees||{}).filter(([month])=>{try{monthIndex(month);return inPeriod('',(()=>{const idx=monthIndex(month);return String(Math.floor(idx/12))+'-'+String(idx%12+1).padStart(2,'0')})())}catch{return false}}).sort(([a],[b])=>monthIndex(a)-monthIndex(b)).map(([month,record])=>{
  const copy=JSON.parse(JSON.stringify(s));copy.fees={...(copy.fees||{})};recalculateTuition(copy);const r=copy.fees[month]||record;
  return [month,sessionsInMonth(copy,month),collectible(r),received(r),outstanding(r),Number(r.creditRemaining)||0,r.status||'Chưa đóng',r.paymentDate||'',r.paymentNote||''];
 });
 const attended=attendance.filter(r=>['Có mặt','Muộn'].includes(r.status)||r.status==='Vắng'&&r.makeup===true).length;
 const summaryRows=fees.map(r=>[r[0],r[1],r[2],r[3],r[4],r[5],r[6],r[7],r[8]]);
 const total=(index)=>summaryRows.reduce((n,row)=>n+(Number(row[index])||0),0);
 const periodLabel=period==='all'?'TOÀN BỘ THỜI GIAN':period.startsWith('month:')?'THÁNG '+period.slice(11,13)+'/'+period.slice(6,10):period.startsWith('year:')?'NĂM HỌC '+period.slice(5)+'–'+(Number(period.slice(5))+1):period.startsWith('hk1:')?'HỌC KỲ I · '+period.slice(4)+'–'+(Number(period.slice(4))+1):'HỌC KỲ II · '+period.slice(4)+'–'+(Number(period.slice(4))+1);
 const sheets=[
  {name:'TỔNG HỢP',title:'BÁO CÁO HỌC TẬP & HỌC PHÍ',subtitle:periodLabel+' · '+c.name+' · '+s.name,headers:['Hạng mục','Giá trị','Đơn vị'],rows:[['Học sinh',s.name,''],['SBD',String(s.sbd),''],['Lớp',c.name,''],['Tổng buổi có ghi nhận',attendance.length,'buổi'],['Có mặt / muộn / học bù',attended,'buổi'],['Vắng không học bù',attendance.filter(r=>r.status==='Vắng'&&!r.makeup).length,'buổi'],['Số tháng học phí đã công bố',fees.length,'tháng'],['Tổng phải thu',total(2),'đồng'],['Tổng đã nộp',total(3),'đồng'],['Tổng còn thiếu',total(4),'đồng'],['Dư chuyển kỳ sau',fees.at(-1)?.[5]||0,'đồng']],widths:[36,24,16]},
  {name:'ĐIỂM DANH',title:'CHI TIẾT ĐIỂM DANH',subtitle:periodLabel+' · '+c.name+' · '+s.name,headers:['STT','Ngày học','Buổi','Trạng thái','Học bù','Tháng tính phí','Ghi chú'],rows:attendance.map((r,i)=>[i+1,r.date,String(r.session||'1'),r.status||'',r.makeup?'Có':'Không',r.billingMonth||'',r.note||'']),widths:[7,18,10,18,12,18,36]},
  {name:'HỌC PHÍ',title:'CHI TIẾT HỌC PHÍ ĐÃ CÔNG BỐ',subtitle:periodLabel+' · '+c.name+' · '+s.name,headers:['Tháng','Số buổi tính phí','Phải thu','Đã nộp','Còn thiếu','Dư chuyển sau','Trạng thái','Ngày thanh toán','Ghi chú'],rows:summaryRows,money:[2,3,4,5],totals:(()=>{const a=Array(9).fill('');a[0]='TỔNG CỘNG';for(const i of [2,3,4])a[i]=total(i);return a})(),widths:[18,15,18,18,18,18,18,18,34]}
 ];
 const safeName=String(s.sbd).replace(/[^A-Za-z0-9_-]/g,'_');
 return {filename:'BAO_CAO_HOC_TAP_HOC_PHI_'+safeName+'.xlsx',bytes:styledWorkbook(sheets)};
}
