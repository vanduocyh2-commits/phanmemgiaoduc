const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const children=n=>[...(n?.children||[])],child=(n,name)=>children(n).find(n=>n.localName===name),value=n=>n?.getAttribute('w:val')||n?.getAttribute('m:val')||n?.getAttribute('val')||'';
function tex(n){if(!n)return '';const c=name=>tex(child(n,name));switch(n.localName){case 't':return n.textContent;case 'f':return '\\frac{'+c('num')+'}{'+c('den')+'}';case 'rad':return '\\sqrt'+(c('deg')?'['+c('deg')+']':'')+'{'+c('e')+'}';case 'sSup':return '{'+c('e')+'}^{'+c('sup')+'}';case 'sSub':return '{'+c('e')+'}_{'+c('sub')+'}';case 'sSubSup':return '{'+c('e')+'}_{'+c('sub')+'}^{'+c('sup')+'}';case 'nary':return (value(child(child(n,'naryPr'),'chr'))||'∑')+'_{'+c('sub')+'}^{'+c('sup')+'} '+c('e');default:return children(n).filter(c=>!c.localName.endsWith('Pr')).map(tex).join('');}}
function wordImportHtml(previewHtml){
 const parsed=new DOMParser().parseFromString(previewHtml,'text/html'),root=parsed.querySelector('article')||parsed.body;
 const clean=node=>{const copy=node.cloneNode(true);for(const math of copy.querySelectorAll('.katex')){const source=math.querySelector('annotation[encoding="application/x-tex"]')?.textContent;if(source)math.replaceWith(parsed.createTextNode('$'+source+'$'));}const paragraphs=[...copy.querySelectorAll('p')];return (paragraphs.length?paragraphs.map(p=>p.textContent).join(' '):copy.textContent).replace(/\s+/g,' ').trim();};
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/\s+/g,' ').trim();
 const answerMap=new Map(),solutionMap=new Map(),tables=[...root.querySelectorAll('table')];
 for(const table of tables){
  const rows=[...table.rows].map(row=>[...row.cells].map(clean));if(!rows.length)continue;
  const header=rows[0].map(normalize);
  const answerTable=header.some(x=>x==='cau')&&header.some(x=>x.includes('dap an'))&&header.some(x=>x.includes('noi dung cau hoi'));
  const solutionTable=header.some(x=>x==='cau')&&header.some(x=>x.includes('loi giai chi tiet'));
  if(answerTable){
   for(const row of rows.slice(1)){
    const number=String(row[0]||'').match(/\d+/)?.[0],kind=normalize(row[1]),raw=String(row[3]||'').trim();if(!number||!raw)continue;
    let answer='';
    if(kind.includes('dung / sai')||kind.includes('dung sai')){const normalizedRaw=normalize(raw);const marks=[...normalizedRaw.matchAll(/[a-d]\s*[.)]\s*(dung|sai)/gi)].map(m=>m[1].toLowerCase()==='dung'?'Đ':'S');if(marks.length===4)answer=marks.join('');}
    else if(kind.includes('tra loi ngan')||kind.includes('dap so'))answer=raw.match(/[-+]?\d+(?:[.,]\d+)?/)?.[0]||'';
    else answer=raw.match(/(?:^|\s)([ABCD])\s*[·.)]/i)?.[1]?.toUpperCase()||raw.match(/^([ABCD])\b/i)?.[1]?.toUpperCase()||'';
    if(answer)answerMap.set(number,answer);
   }
   table.remove();continue;
  }
  if(solutionTable){
   for(const row of rows.slice(1)){const number=String(row[0]||'').match(/\d+/)?.[0],solution=String(row[2]||'').trim();if(number&&solution)solutionMap.set(number,solution);}
   table.remove();continue;
  }
  const flatCells=rows.flat(),optionRow=flatCells.length===4&&flatCells.every((cell,i)=>new RegExp('^'+'ABCD'[i]+'[.)]','i').test(cell.trim()));
  const tfTable=header.some(x=>x.includes('noi dung menh de'))&&header.some(x=>x==='dung')&&header.some(x=>x==='sai');
  if(optionRow||tfTable){
   const fragment=parsed.createDocumentFragment(),items=optionRow?flatCells:rows.slice(1).map(row=>row[0]).filter(Boolean);
   for(const item of items){const p=parsed.createElement('p');p.textContent=String(item).trim().replace(/^([A-D])[.)]/i,(_,letter)=>letter.toLowerCase()+')');fragment.append(p);}
   table.replaceWith(fragment);
  }
 }
 const questionNodes=[...root.querySelectorAll('p')];
 for(let i=0;i<questionNodes.length;i++){
  const question=questionNodes[i],match=question.textContent.trim().match(/^Câu\s*(\d+)\s*[.:)]/i);if(!match)continue;
  const number=match[1],answer=answerMap.get(number),solution=solutionMap.get(number);if(!answer&&!solution)continue;
  let anchor=question,next=question.nextElementSibling;
  while(next&&!/^Câu\s*\d+\s*[.:)]/i.test(next.textContent.trim())&&!/^PHẦN\s+/i.test(next.textContent.trim())&&!/^ĐÁP ÁN/i.test(next.textContent.trim())&&!/^LỜI GIẢI/i.test(next.textContent.trim())){
   if(/^Đáp án\s*[:：]?\s*$/i.test(next.textContent.trim())){if(answer)next.textContent='Đáp án: '+answer;anchor=next;break;}
   anchor=next;next=next.nextElementSibling;
  }
  if(answer&&!/^Đáp án:/i.test(anchor.textContent.trim())){const p=parsed.createElement('p');p.textContent='Đáp án: '+answer;anchor.after(p);anchor=p;}
  if(solution){const p=parsed.createElement('p');p.textContent='Giải thích: '+solution;anchor.after(p);}
 }
 return root.outerHTML;
}
export async function readWordDocument(blob){if(!globalThis.XLSX?.CFB)throw Error('Chưa tải được thư viện đọc Word. Tải lại trang rồi thử lại.');const zip=globalThis.XLSX.CFB.read(new Uint8Array(await blob.arrayBuffer()),{type:'array'}),files=new Map(zip.FullPaths.map((p,i)=>[p.replace(/^Root Entry\//,''),zip.FileIndex[i]?.content]));const bytes=files.get('word/document.xml');if(!bytes)throw Error('Chỉ xem trực tiếp được Word .docx. File .doc cũ cần lưu lại thành .docx trong Word.');if(bytes.length>8e6)throw Error('Nội dung Word quá lớn để xem trực tiếp.');const decode=b=>new TextDecoder().decode(b),doc=new DOMParser().parseFromString(decode(bytes),'application/xml');if(doc.querySelector('parsererror'))throw Error('Nội dung Word không hợp lệ.');const rel=new Map();if(files.has('word/_rels/document.xml.rels')){const r=new DOMParser().parseFromString(decode(files.get('word/_rels/document.xml.rels')),'application/xml');for(const n of r.getElementsByTagName('Relationship'))if(!n.getAttribute('TargetMode'))rel.set(n.getAttribute('Id'),n.getAttribute('Target'));}
 let text=[];const render=n=>{const k=n.localName;if(k==='oMath'||k==='oMathPara'){const t=tex(n);if(k==='oMathPara'&&child(n,'oMath'))return children(n).filter(c=>c.localName==='oMath').map(render).join('');try{return globalThis.katex?globalThis.katex.renderToString(t,{throwOnError:false,output:'htmlAndMathml'}):'<span>'+esc(t)+'</span>';}catch{return esc(t);}}if(k==='t')return esc(n.textContent);if(k==='br')return '<br>';if(k==='tab')return '　';if(k==='blip'){const id=n.getAttribute('r:embed'),target=rel.get(id);if(!target)return '';const path='word/'+target.replace(/^\.\//,''),b=files.get(path);if(!b||b.length>8e6||!/^word\/media\/[^/]+\.(png|jpg|jpeg|gif|webp)$/i.test(path))return '';let raw='';for(let i=0;i<b.length;i+=8192)raw+=String.fromCharCode(...b.subarray(i,i+8192));const ext=path.split('.').pop().toLowerCase();return '<img alt="Ảnh trong đề" style="max-width:100%;height:auto" src="data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+btoa(raw)+'">';}if(k==='r'){let h=children(n).filter(c=>c.localName!=='rPr').map(render).join(''),pr=child(n,'rPr');if(child(pr,'b'))h='<b>'+h+'</b>';if(child(pr,'i'))h='<i>'+h+'</i>';if(child(pr,'u'))h='<u>'+h+'</u>';return h;}if(k==='p'){const plain=plainText(n);text.push(plain);const align=value(child(child(n,'pPr'),'jc'));return '<p style="margin:7px 0;line-height:1.45;text-align:'+({center:'center',right:'right',both:'justify'}[align]||'left')+'">'+children(n).filter(c=>c.localName!=='pPr').map(render).join('')+'</p>';}if(k==='tbl')return '<table style="border-collapse:collapse;width:100%">'+children(n).filter(c=>c.localName==='tr').map(render).join('')+'</table>';if(k==='tr')return '<tr>'+children(n).filter(c=>c.localName==='tc').map(render).join('')+'</tr>';if(k==='tc')return '<td style="border:1px solid #cbd5e1;padding:7px">'+children(n).filter(c=>c.localName!=='tcPr').map(render).join('')+'</td>';if(k.endsWith('Pr'))return '';return children(n).map(render).join('');};
 function plainText(n){if(n.localName==='oMath')return '$'+tex(n)+'$';if(n.localName==='t')return n.textContent;if(n.localName==='br')return '\n';return children(n).filter(c=>!c.localName.endsWith('Pr')).map(plainText).join('');}
 const body=doc.getElementsByTagNameNS('*','body')[0];const previewHtml='<article class="word-preview-page" style="background:white;color:#111;max-width:794px;margin:auto;padding:28px;font:13pt Times New Roman,serif;overflow-wrap:anywhere">'+children(body).map(render).join('')+'</article>';return {html:wordImportHtml(previewHtml),previewHtml,text:text.join('\n')};}
let serial=0;
export function wordAttachment(file,readBlob){const id='word-document-preview-'+(++serial);setTimeout(async()=>{const target=document.getElementById(id);if(!target)return;try{const result=await readWordDocument(await readBlob(file));if(target.isConnected)target.innerHTML=result.previewHtml||result.html;}catch(e){if(target.isConnected)target.textContent=e.message;}},0);return '<section class="ts-attachment"><b>'+esc(file.name)+'</b><p class="ts-help">Bản xem Word trực tiếp. Bố cục có thể khác Word; giữ file gốc để in đúng mẫu.</p><div id="'+id+'" style="max-height:75vh;overflow:auto;background:#e2e8f0;border:1px solid #cbd5e1">Đang đọc Word…</div></section>';}
