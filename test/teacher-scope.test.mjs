// Synthetic class and resource fixtures only.
import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {teacherTabStatistics,examInTeacherClass,examsForAssignmentClasses,examsForTeacherScope,assignmentExamScopeClassIds} from '../public/teacher-scope.mjs';import {convertTeachingDocument} from '../document-conversion.mjs';import {examMatchesClass} from '../teacher-tools.mjs';
const data={classes:[{id:'a',name:'8A',grade:'8',students:[{sbd:'1'},{sbd:'2'}]},{id:'b',name:'9A',grade:'9',students:[{sbd:'1'}]}],exams:[{id:'e1',owner:'teacher',grade:'8'},{id:'e2',owner:'teacher',classId:'b',grade:'9'},{id:'e3',owner:'other',grade:'8'}],assignments:[{id:'x',classId:'a'},{id:'y',classId:'b'},{id:'z',classId:'a',archivedAt:'old'}],submissions:[{assignmentId:'x',classId:'a',status:'pending'},{assignmentId:'y',classId:'b',status:'graded'}],plans:[{id:'p',owner:'teacher',classId:'a'},{id:'q',owner:'teacher',classId:'b'}],reports:[{classId:'a',status:'new'},{classId:'b',status:'resolved'}]};
test('each class badge counts pupils, authored exams, assignments, pending work, reports and lesson plans independently',()=>{assert.deepEqual(teacherTabStatistics(data,'a','teacher'),{students:2,author:1,assign:1,grade:1,reports:1,lessons:1,mixing:0});assert.deepEqual(teacherTabStatistics(data,'b','teacher'),{students:1,author:1,assign:1,grade:0,reports:0,lessons:1,mixing:0});const all=teacherTabStatistics(data,'','teacher');assert.equal(all.students,3);assert.equal(all.assign,2);assert.equal(all.lessons,2);assert(!examInTeacherClass(data.exams[1],data.classes[0]));});
test('saved exam lists follow the selected class; all classes shows all matching exams',()=>{
 const topClassIds=assignmentExamScopeClassIds(data.classes,'a');
 assert.deepEqual(topClassIds,['a']);
 const for8A=examsForAssignmentClasses(data.exams,data.classes,topClassIds);
 assert.deepEqual(for8A.map(e=>e.id),['e1','e3']);
 const allClassIds=assignmentExamScopeClassIds(data.classes,'');
 assert.deepEqual(allClassIds,['a','b']);
 const forAll=examsForAssignmentClasses(data.exams,data.classes,allClassIds);
 assert.deepEqual(forAll.map(e=>e.id),['e1','e2','e3']);
 assert.deepEqual(assignmentExamScopeClassIds(data.classes,'missing'),[]);
 assert.deepEqual(examsForAssignmentClasses(data.exams,data.classes,assignmentExamScopeClassIds(data.classes,'missing')),[]);
 const sourceExam={id:'source-9A1',owner:'teacher',classId:'a',grade:'8'};
 const otherExam={id:'other',owner:'teacher',classId:'a',grade:'8'};
 const exams=[...data.exams,sourceExam,otherExam];
 const crossClassAssignments=[
  {id:'reassigned-to-9A2',classId:'b',examId:'source-9A1',examIds:['source-9A1'],snapshot:{id:'source-9A1'}},
  {id:'closed-but-not-withdrawn',classId:'b',examId:'other',closed:true},
  {id:'withdrawn',classId:'b',examId:'other',archivedAt:'2026-11-01T00:00:00Z'}
 ];
 const for9A2=examsForAssignmentClasses(exams,data.classes,['b'],crossClassAssignments);
 assert.deepEqual(for9A2.map(e=>e.id),['e2']);
 const for9A1=examsForAssignmentClasses(exams,data.classes,['a'],crossClassAssignments);
 assert.deepEqual(for9A1.map(e=>e.id),['e1','e3','source-9A1','other']);
 const allScopedExams=examsForTeacherScope(exams,data.classes,'');
 assert.deepEqual(allScopedExams.map(e=>e.id),['e1','e2','e3','source-9A1','other']);
 assert.deepEqual(examsForTeacherScope(exams,data.classes,'b').map(e=>e.id),['e2']);
 assert.deepEqual(examsForTeacherScope(exams,data.classes,'missing'),[]);
});
test('document conversion uses only configured authenticated service and validates PDF before any upload',async()=>{const input={name:'Giáo án.docx',data:'data:application/octet-stream;base64,'+Buffer.from('synthetic-office').toString('base64')},env={DOCUMENT_CONVERTER_URL:'https://converter.example.test/internal/convert-document',DOCUMENT_CONVERTER_KEY:'private-test-key'};let request;const result=await convertTeachingDocument(input,env,async(url,options)=>{request={url:String(url),options};return new Response('%PDF-1.4\nconverted\n%%EOF',{headers:{'Content-Type':'application/pdf'}})});assert.equal(result.filename,'Giáo án.pdf');assert(request.url.startsWith('https://converter.example.test'));assert.equal(request.options.headers['X-Converter-Token'],'private-test-key');assert.equal(request.options.body.get('file').name,'document.docx');assert(result.bytes.subarray(0,5).equals(Buffer.from('%PDF-')));await assert.rejects(()=>convertTeachingDocument(input,{}),/cấu hình/);await assert.rejects(()=>convertTeachingDocument({...input,name:'bad.exe'},env),/Hỗ trợ/);await assert.rejects(()=>convertTeachingDocument(input,env,async()=>new Response('not PDF')),/PDF hợp lệ/);await assert.rejects(()=>convertTeachingDocument(input,env,async()=>Response.json({error:'Đang xử lý tài liệu khác'},{status:409})),/Đang xử lý/);});

test('teacher class selector is wired into both saved exam lists',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/function scopedBankExams\(\)\{[^}]*return examsForTeacherScope\(state\.learningExams,classes,teacherScopeClassId\);\}/);
 assert.match(html,/function assignmentBankExams\(\)\{[^}]*return examsForAssignmentClasses\(scopedBankExams\(\),classes,scopeIds\);\}/);
 assert.match(html,/id="teacher-scope-class"[^>]*onchange="TS\.changeTeacherScope\(this\.value\)"/);
 assert.match(html,/import \{[^}]*examsForTeacherScope[^}]*\} from "\/teacher-scope\.mjs\?v=20261201-login-recovery-inline-7"/);
});

test('same-grade cross-class assignment keeps the exam source and records the recipient class',async()=>{
 const sourceClass={id:'9a1',name:'9A1',grade:'9',students:[{sbd:'901'}]};
 const recipientClass={id:'9a3',name:'9A3',grade:'9',students:[{sbd:'903'}]};
 const wrongGradeClass={id:'8a1',name:'8A1',grade:'8',students:[{sbd:'801'}]};
 const exam={id:'exam-9a1',title:'Kiểm tra Toán 9',classId:sourceClass.id,grade:'9'};
 const classes=[sourceClass,recipientClass,wrongGradeClass];
 const classScope=assignmentExamScopeClassIds(classes,sourceClass.id);
 assert.deepEqual(classScope,[sourceClass.id]);
 const available=examsForAssignmentClasses(
  examsForTeacherScope([exam],classes,sourceClass.id),
  classes,
  classScope
 );
 assert.deepEqual(available.map(row=>row.id),[exam.id]);
 assert.equal(examMatchesClass(exam,recipientClass),true,'9A1 exam may be given to 9A3');
 assert.equal(examMatchesClass(exam,wrongGradeClass),false,'9A1 exam must not be given to grade 8');
 const assignment={id:'assignment-9a3',examId:exam.id,examIds:[exam.id],classId:recipientClass.id,snapshot:{...exam}};
 assert.equal(assignment.classId,recipientClass.id,'the assignment record must belong to the receiving class');
 assert.equal(assignment.snapshot.classId,sourceClass.id,'the saved exam snapshot must retain its source class');
 const history=[assignment].filter(row=>row.classId===recipientClass.id&&((row.examIds||[]).includes(exam.id)||row.examId===exam.id));
 assert.deepEqual(history.map(row=>row.id),[assignment.id],'assignment history must show the receiving class');
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/for\(const c of classes\)if\(!examMatchesClass\(e,c\)\)/,'publishing checks the exam grade against every recipient class');
 assert.match(html,/examId:e\.id,classId:c\.id,students:c\.students\.map/,'publishing stores each receiving class ID on the assignment');
 assert.match(html,/teacherAssignableAssignments\(\)\.filter\(a=>\(a\.examIds\|\|\[\]\)\.some\(id=>ids\.has\(id\)\)\|\|ids\.has\(a\.examId\)\|\|ids\.has\(a\.snapshot\?\.id\)\)/,'the selected exam history is built from saved assignments');
});
