import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQuestionExtractionPrompt,decodeQuestionSource,normalizeExtractedQuestions,questionExtractionMime} from '../ai-question-extraction.mjs';

test('teacher-selected subject and grade are fixed in the extraction prompt',()=>{
 const prompt=buildQuestionExtractionPrompt({subject:'Vật lý',grade:'10',filename:'de.pdf'});
 assert.match(prompt,/Môn học do giáo viên chọn là nguồn dữ liệu có thẩm quyền/);
 assert.match(prompt,/Tuyệt đối không tự đổi môn học hoặc khối\/lớp/);
 assert.match(prompt,/Vật lý/); assert.match(prompt,/10/);
});
test('accepts supported file types and rejects unknown types',()=>{
 assert.equal(questionExtractionMime('scan.PNG'),'image/png');
 assert.throws(()=>questionExtractionMime('program.exe'),/Chỉ hỗ trợ/);
 const data=Buffer.from('test').toString('base64');
 assert.equal(decodeQuestionSource({name:'scan.png',type:'image/png',data:'data:image/png;base64,'+data}).bytes.toString(),'test');
 assert.throws(()=>decodeQuestionSource({name:'scan.png',type:'image/png',data:'data:image/jpeg;base64,'+data}),/không hợp lệ/);
});
test('keeps selected subject and grade, flags incomplete classification for review',()=>{
 const result=normalizeExtractedQuestions({questions:[{number:'1',type:'mcq',text:'Câu hỏi',options:['A','B','C','D'],level:'NB',chapter:'',lesson:''}]},{subject:'Toán',grade:'12'});
 assert.equal(result.subject,'Toán'); assert.equal(result.grade,'12');
 assert.equal(result.questions[0].subject,'Toán'); assert.equal(result.questions[0].grade,'12');
 assert.equal(result.questions[0].needsTeacherReview,true);
});
