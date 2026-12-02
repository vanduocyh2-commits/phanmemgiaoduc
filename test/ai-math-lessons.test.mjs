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

test('production deploy uses the guarded repository deploy script and verifies live browser modules',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.match(workflow,/sudo -n \/usr\/bin\/bash \/opt\/phanmemgiaoduc\/ops\/phanmemgiaoduc-deploy\.sh/);
 assert.match(workflow,/PORTAL_HEALTH_CHECK_SUCCESS/);
 assert.match(workflow,/teacher-scope\.mjs/);
 assert.match(workflow,/ai-math-lessons-copy-ui\.mjs/);
 assert.match(workflow,/curl --fail --silent --show-error --max-time 5 http:\/\/127\.0\.0\.1:3000\/teacher-scope\.mjs -o \/tmp\/teacher-scope-check\.mjs/);
 assert.match(workflow,/grep -Fq "export function examsForTeacherScope" \/tmp\/teacher-scope-check\.mjs/);
 assert.match(workflow,/DEPLOY_AND_LIVE_MODULE_CHECKS_SUCCESS/);
 assert.doesNotMatch(workflow,/source-deploy "\$SHA"/);
 assert.doesNotMatch(workflow,/sudo install -o centerapp/);
});
