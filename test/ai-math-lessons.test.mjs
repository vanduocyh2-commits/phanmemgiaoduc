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
test('standalone AI lesson UI is present and explicitly served as a public module',async()=>{
 const [server,ui]=await Promise.all([
  readFile(new URL('../portal-server.mjs',import.meta.url),'utf8'),
  readFile(new URL('../public/ai-math-lessons-copy-ui.mjs',import.meta.url),'utf8')
 ]);
 assert.match(server,/p==='\/ai-math-lessons-copy-ui\.mjs'\?'ai-math-lessons-ui\.mjs'/);
 assert.match(ui,/Sao chép câu lệnh & Mở Gemini/);
 assert.match(ui,/Chỉ sao chép câu lệnh/);
});

test('production deploy installs the standalone AI UI asset before verifying its route',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.match(workflow,/RAW="https:\/\/raw\.githubusercontent\.com\/vanduocyh2-commits\/phanmemgiaoduc\/\$SHA"/);
 assert.match(workflow,/source-deploy "\$SHA"/);
 assert.match(workflow,/public\/ai-math-lessons-ui\.mjs/);
 assert.match(workflow,/install -o centerapp -g centerapp -m 0644/);
 assert.match(workflow,/LIVE_JAVASCRIPT_MODULES_VERIFIED/);
});
