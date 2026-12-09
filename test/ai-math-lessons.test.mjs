import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../public/ai-math-lessons-ui.mjs',import.meta.url),'utf8');
function buildPrompt(){
 const start=source.indexOf('function buildPrompt(meta){');
 const end=source.indexOf('\nasync function copyText',start);
 assert.ok(start>=0&&end>start,'AI lesson prompt builder is present');
 const context={};
 vm.runInNewContext(source.slice(start,end)+'\nglobalThis.buildPrompt=buildPrompt;',context);
 return context.buildPrompt;
}
test('builds an AI lesson prompt from the selected grade, book, chapter and lesson',()=>{
 const prompt=buildPrompt()({grade:'Khối 8',book:'Kết nối tri thức – Tập 1',chapter:'Chương I. Đa thức',lesson:'Bài 1. Đơn thức'});
 assert.match(prompt,/Khối: Khối 8/);
 assert.match(prompt,/Bộ sách \/ tập: Kết nối tri thức – Tập 1/);
 assert.match(prompt,/Chương: Chương I\. Đa thức/);
 assert.match(prompt,/Bài học: Bài 1\. Đơn thức/);
 assert.match(prompt,/GDPT 2018/);
});
test('AI lesson prompt requires teacher review and student-facing exercises with validated answer indexes',()=>{
 const prompt=buildPrompt()({grade:'Khối 8',book:'Sách',chapter:'Chương 1',lesson:'Bài 1'});
 assert.match(prompt,/giáo viên phải kiểm duyệt trước khi sử dụng/);
 assert.match(prompt,/"studentSummary"/);
 assert.match(prompt,/"studentExercises"/);
 assert.match(prompt,/"correctIndex":0/);
 assert.match(prompt,/Chỉ trả về JSON hợp lệ/);
});
test('AI lesson UI offers copy-only and copy-and-open-Gemini actions',()=>{
 assert.match(source,/Sao chép câu lệnh & Mở Gemini/);
 assert.match(source,/Chỉ sao chép câu lệnh/);
 assert.match(source,/window\.open\('https:\/\/gemini\.google\.com\/app'/);
 assert.match(source,/await copyText\(prompt\)/);
});

test('portal serves the current teacher-scope module embedded in the deployed server',async()=>{
 const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
 assert.match(server,/p==='\/teacher-scope\.mjs'\)\{res\.writeHead\(200/);
 assert.match(server,/return res\.end\(embeddedTeacherScope\)/);
 assert.match(server,/export function examsForTeacherScope/);
});
test('AI lesson UI is embedded in the portal and served without a separate file dependency',async()=>{
 const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
 assert.match(server,/p==='\/ai-math-lessons-copy-ui\.mjs'\)\{res\.writeHead\(200/);
 assert.match(server,/return res\.end\(embeddedAiMathLessonsUI\)/);
 assert.match(server,/Sao chép câu lệnh & Mở Gemini/);
 assert.match(server,/Chỉ sao chép câu lệnh/);
});

test('production deploy uses the authorized VPS source helper and verifies the live tuition recovery UI',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
  assert.match(workflow,/\/usr\/local\/sbin\/phanmemgiaoduc-ai-modules-deploy/);
  assert.match(workflow,/sudo -n \/usr\/local\/sbin\/phanmemgiaoduc-ai-modules-deploy "\$SHA"/);
  assert.match(workflow,/AI_MODULES_AND_SOURCE_DEPLOY_SUCCESS/);
  assert.match(workflow,/AI_QUESTION_EXTRACTION_MODULE_CHECK_SUCCESS/);
 assert.match(workflow,/PORTAL_HEALTH_CHECK_SUCCESS/);
 assert.match(workflow,/teacher-scope\.mjs/);
 assert.match(workflow,/ai-math-lessons-copy-ui\.mjs/);
 assert.match(workflow,/restore-center-november/);
 assert.match(workflow,/Tính lại tháng đang chọn · Toàn trung tâm/);
 assert.match(workflow,/TUITION_HISTORY_ENROLLMENT_DATE_UI_SUCCESS/);
 assert.match(workflow,/DEPLOY_AND_LIVE_TUITION_CHECKS_SUCCESS/);
 assert.doesNotMatch(workflow,/restoreBothAffectedClasses:true/);
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/\/api\/tuition\/restore-center-november/);
 assert.equal((html.match(/window\.app\.recalculateCenterMonth\(\)/g)||[]).length,1);
 assert.doesNotMatch(html,/Tính lại học phí T11 · 9A3/);
 const historyUi=await readFile(new URL('../public/admin-tuition-history-ui.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(historyUi,/id="restore-class-billing-months"/);
 assert.match(server,/restoreWholeCenter/);
 assert.match(server,/\/api\/tuition\/restore-center-november/);
 assert.match(server,/function recoveryCalculation\(d,c,s,month\)/);
 assert.doesNotMatch(server,/recoveryCalculation} from '\.\/tuition-maintenance\.mjs'/);
 assert.doesNotMatch(workflow,/sudo install -o centerapp/);
});
