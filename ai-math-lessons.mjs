// Compatibility name required by the installed VPS AI-modules deploy helper.
// This module provides the AI question-extraction backend functions consumed by portal-server.mjs.
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MIME_BY_EXT = Object.freeze({
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
});
const TYPES = new Set(['mcq', 'tf', 'short', 'essay']);

export function questionExtractionMime(name, declaredType = '') {
  const ext = String(name || '').split('.').pop().toLowerCase();
  const mime = MIME_BY_EXT[ext] || String(declaredType || '').split(';')[0].toLowerCase();
  if (!Object.values(MIME_BY_EXT).includes(mime)) throw new Error('Chỉ hỗ trợ PDF, Word, PowerPoint, Excel, JPG, PNG hoặc WebP.');
  return mime;
}
export function decodeQuestionSource({name, type, data}) {
  const mime = questionExtractionMime(name, type);
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  if (!match || match[1].toLowerCase() !== mime) throw new Error('Dữ liệu tệp không hợp lệ hoặc MIME không khớp phần mở rộng.');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_FILE_BYTES) throw new Error('Tệp phải có dung lượng từ 1 byte đến 10 MB.');
  return {mime, bytes};
}
export function buildQuestionExtractionPrompt({subject, grade, filename}) {
  return [
    'Bạn là hệ thống trích xuất đề thi giáo dục. Môn học do giáo viên chọn là nguồn dữ liệu có thẩm quyền: "'+subject+'". Khối/lớp do giáo viên chọn: "'+grade+'". Tên tệp: "'+filename+'".',
    'Tuyệt đối không tự đổi môn học hoặc khối/lớp. Nếu nội dung có vẻ không khớp, chỉ ghi cảnh báo trong warnings.',
    'Đọc toàn bộ tài liệu và tách từng câu hỏi theo cấu trúc thực tế. Không bỏ sót câu, ý a/b/c/d, phương án, bảng, dữ liệu, biểu thức, hình minh họa, đáp án và lời giải nếu có.',
    'Không viết lại hoặc diễn giải nội dung đề. Giữ nguyên tiếng Việt, ký hiệu, số liệu, biểu thức và thứ tự. Nếu không đọc chắc, ghi uncertainty và không đoán.',
    'Phân loại type: mcq (4 lựa chọn), tf (đúng/sai nhiều mệnh đề), short (trả lời ngắn/điền khuyết), essay (tự luận hoặc cấu trúc chưa tương thích hệ thống). Lưu dạng nguyên bản ở sourceType và rawStructure.',
    'Đề xuất chapter, lesson, topic, level (NB, TH, VD, VDC); nếu không chắc để trống và đưa vào needsTeacherReview. Không tự bịa tên chương/bài.',
    'Trả về JSON hợp lệ, không markdown, theo schema: {"subject":"...","grade":"...","warnings":[],"questions":[{"number":"1","type":"mcq|tf|short|essay","sourceType":"...","text":"...","options":[],"statements":[],"answer":"","explanation":"","chapter":"","lesson":"","topic":"","level":"NB|TH|VD|VDC|","points":0,"rawStructure":"","visualDescription":"","needsTeacherReview":true,"uncertainty":""}]}',
    'Với câu trắc nghiệm chỉ điền options khi có đủ lựa chọn; với đúng/sai điền statements giữ nguyên từng ý. Không suy luận đáp án nếu tài liệu không cung cấp. Câu không thuộc các dạng trên vẫn trích nguyên văn và ánh xạ essay, giữ sourceType.',
    'Nếu có bảng/hình/đồ thị, mô tả vị trí và nội dung nhìn thấy trong visualDescription, không tự dựng lại hình hoặc thay số liệu.',
    'Chỉ trả về JSON theo schema, giữ đúng subject và grade đã chọn.'
  ].join('\n\n');
}
export function normalizeExtractedQuestions(value, {subject, grade}) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.questions)) throw new Error('AI không trả về danh sách câu hỏi hợp lệ.');
  const questions = value.questions.slice(0, 300).map((row, index) => {
    const type = TYPES.has(row?.type) ? row.type : 'essay';
    const level = ['NB','TH','VD','VDC'].includes(row?.level) ? row.level : '';
    const options = Array.isArray(row?.options) ? row.options.slice(0, 8).map(x => String(x).slice(0, 4000)) : [];
    const statements = Array.isArray(row?.statements) ? row.statements.slice(0, 12).map(x => String(x).slice(0, 4000)) : [];
    const text = String(row?.text || '').slice(0, 30000).trim();
    const needsTeacherReview = row?.needsTeacherReview === true || !level ||
      !String(row?.chapter || '').trim() || !String(row?.lesson || '').trim() ||
      (type === 'mcq' && options.length !== 4) || (type === 'tf' && statements.length !== 4) || !text;
    return {
      id: 'extract-'+(index+1), number: String(row?.number || index+1).slice(0, 40), type,
      sourceType: String(row?.sourceType || row?.type || 'khác').slice(0, 100),
      text, options, statements, answer: String(row?.answer || '').slice(0, 10000),
      explanation: String(row?.explanation || '').slice(0, 12000),
      chapter: String(row?.chapter || '').slice(0, 300), lesson: String(row?.lesson || '').slice(0, 300),
      topic: String(row?.topic || '').slice(0, 300), level, points: Math.max(0, Math.min(10, Number(row?.points) || 0)),
      rawStructure: String(row?.rawStructure || '').slice(0, 12000),
      visualDescription: String(row?.visualDescription || '').slice(0, 3000),
      needsTeacherReview, uncertainty: String(row?.uncertainty || '').slice(0, 1000),
      subject, grade
    };
  });
  if (!questions.length) throw new Error('Không tìm thấy câu hỏi nào trong tài liệu.');
  return {subject, grade, warnings: Array.isArray(value.warnings) ? value.warnings.slice(0, 20).map(x => String(x).slice(0, 500)) : [], questions};
}
export async function extractQuestionsWithGemini({apiKey, model='gemini-3.8-flash', subject, grade, filename, mime, bytes, fetchImpl=fetch}) {
  if (!apiKey) throw new Error('Máy chủ chưa cấu hình GEMINI_API_KEY trên VPS.');
  const prompt = buildQuestionExtractionPrompt({subject, grade, filename});
  let content;
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mime === 'application/msword' || mime.includes('powerpoint') || mime.includes('excel')) {
    throw new Error('Tệp Word/PowerPoint/Excel cần chuyển đổi sang PDF trước khi AI đọc. Chức năng chuyển đổi hiện tại chưa hỗ trợ Excel.');
  }
  content = [{text: prompt}, {inline_data: {mime_type: mime, data: bytes.toString('base64')}}];
  const schema = {type:'OBJECT',properties:{
    subject:{type:'STRING'},grade:{type:'STRING'},warnings:{type:'ARRAY',items:{type:'STRING'}},
    questions:{type:'ARRAY',items:{type:'OBJECT',properties:{
      number:{type:'STRING'},type:{type:'STRING',enum:['mcq','tf','short','essay']},sourceType:{type:'STRING'},
      text:{type:'STRING'},options:{type:'ARRAY',items:{type:'STRING'}},statements:{type:'ARRAY',items:{type:'STRING'}},
      answer:{type:'STRING'},explanation:{type:'STRING'},chapter:{type:'STRING'},lesson:{type:'STRING'},topic:{type:'STRING'},
      level:{type:'STRING',enum:['NB','TH','VD','VDC','']},points:{type:'NUMBER'},rawStructure:{type:'STRING'},
      visualDescription:{type:'STRING'},needsTeacherReview:{type:'BOOLEAN'},uncertainty:{type:'STRING'}
    },required:['number','type','sourceType','text','options','statements','answer','explanation','chapter','lesson','topic','level','points','rawStructure','visualDescription','needsTeacherReview','uncertainty']}}
  },required:['subject','grade','warnings','questions']};
  const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent?key='+encodeURIComponent(apiKey);
  const response=await fetchImpl(url,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(120000),body:JSON.stringify({contents:[{role:'user',parts:content}],generationConfig:{responseMimeType:'application/json',responseSchema:schema,maxOutputTokens:16000}})});
  if (!response.ok) throw new Error('Gemini API lỗi ('+response.status+'): '+(await response.text()).slice(0,500));
  const payload=await response.json(), text=payload?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();
  if (!text) throw new Error('Gemini không trả về nội dung. Có thể tài liệu quá dài hoặc hạn mức API đã hết.');
  let parsed; try { parsed=JSON.parse(text); } catch { throw new Error('Không đọc được JSON kết quả từ Gemini.'); }
  // The teacher-selected subject and grade are authoritative; model output cannot override them.
  return normalizeExtractedQuestions(parsed,{subject,grade});
}
