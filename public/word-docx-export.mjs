const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOC_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const escXml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
const local = node => String(node?.localName || node?.nodeName || '').split(':').pop().toLowerCase();
export const children = node => Array.from(node?.childNodes || []).filter(child => child && child.nodeType !== 8);
const textOf = node => String(node?.textContent ?? '');
const attr = (node, name, fallback='') => node?.getAttribute?.(name) ?? fallback;
const hasClass = (node, name) => {
  const value=String(attr(node,'class','')||'');
  return value===name || (' '+value.replace(/\s+/g,' ')+' ').includes(' '+name+' ');
};

function mathRun(value, style='p') {
  const text = String(value ?? '');
  if (!text) return '';
  // OMML CT_R requires m:rPr first (math-specific properties), followed by
  // WordprocessingML run properties directly under m:r. Putting w:rPr inside
  // m:ctrlPr nested within m:rPr violates shared-math.xsd and causes Word to
  // reject the entire DOCX even though tolerant readers may display it.
  return '<m:r><m:rPr><m:sty m:val="' + escXml(style) + '"/></m:rPr><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:eastAsia="Cambria Math"/></w:rPr><m:t xml:space="preserve">' + escXml(text) + '</m:t></m:r>';
}
function mathElement(tag, content, props='') {
  return '<m:' + tag + '>' + (props || '') + content + '</m:' + tag + '>';
}
function mathChildren(nodes) {
  const out = [];
  for (let i=0; i<nodes.length; i++) {
    const node = nodes[i], tag = local(node);
    if ((tag === 'munderover' || tag === 'msubsup' || tag === 'munder' || tag === 'msub') && nodes[i+1] && isNary(node)) {
      const parts = children(node), base = parts[0], lower = parts[1], upper = parts[2];
      const sym = narySymbol(base);
      const hasLower = !!lower, hasUpper = !!upper;
      const sub = hasLower ? mathNode(lower) : '';
      const sup = hasUpper ? mathNode(upper) : '';
      const body = mathNode(nodes[++i]);
      out.push('<m:nary><m:naryPr><m:chr m:val="' + escXml(sym) + '"/><m:limLoc m:val="undOvr"/><m:subHide m:val="' + (hasLower?'0':'1') + '"/><m:supHide m:val="' + (hasUpper?'0':'1') + '"/></m:naryPr><m:sub>' + sub + '</m:sub><m:sup>' + sup + '</m:sup><m:e>' + body + '</m:e></m:nary>');
    } else {
      out.push(mathNode(node));
    }
  }
  return out.join('');
}
function narySymbol(node) {
  const s = textOf(node).trim();
  if (/^[∫∬∭∮∑∏⋃⋂]$/.test(s)) return s;
  return '∫';
}
function isNary(node) {
  const parts=children(node), base=parts[0];
  return !!base && /^[∫∬∭∮∑∏⋃⋂]$/.test(textOf(base).trim());
}
function mathNode(node) {
  if (!node) return '';
  if (node.nodeType === 3 || node.nodeType === 4) return mathRun(node.nodeValue || node.textContent || '');
  const tag=local(node), kids=children(node), c=kids.map(mathNode);
  switch(tag) {
    case 'math':
    case 'mrow':
    case 'semantics':
    case 'mstyle':
    case 'mpadded':
    case 'mphantom':
    case 'merror':
    case 'maction':
      return mathChildren(kids.filter(k => !['annotation','annotation-xml'].includes(local(k))));
    case 'mi': {
      const variant=attr(node,'mathvariant','');
      return mathRun(textOf(node), variant==='normal'||variant==='bold'?'p':'i');
    }
    case 'mn':
    case 'mo':
    case 'mtext':
    case 'ms':
      return mathRun(textOf(node), 'p');
    case 'mspace':
      return mathRun(' ');
    case 'mfrac':
      return '<m:f><m:fPr/><m:num>'+(c[0]||'')+'</m:num><m:den>'+(c[1]||'')+'</m:den></m:f>';
    case 'msqrt':
      return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>'+c.join('')+'</m:e></m:rad>';
    case 'mroot':
      return '<m:rad><m:radPr><m:degHide m:val="0"/></m:radPr><m:deg>'+(c[1]||'')+'</m:deg><m:e>'+(c[0]||'')+'</m:e></m:rad>';
    case 'msup':
      return '<m:sSup><m:e>'+(c[0]||'')+'</m:e><m:sup>'+(c[1]||'')+'</m:sup></m:sSup>';
    case 'msub':
      return '<m:sSub><m:e>'+(c[0]||'')+'</m:e><m:sub>'+(c[1]||'')+'</m:sub></m:sSub>';
    case 'msubsup':
      if (isNary(node)) return '<m:sSubSup><m:e>'+(c[0]||'')+'</m:e><m:sub>'+(c[1]||'')+'</m:sub><m:sup>'+(c[2]||'')+'</m:sup></m:sSubSup>';
      return '<m:sSubSup><m:e>'+(c[0]||'')+'</m:e><m:sub>'+(c[1]||'')+'</m:sub><m:sup>'+(c[2]||'')+'</m:sup></m:sSubSup>';
    case 'munder':
      return '<m:limLow><m:e>'+(c[0]||'')+'</m:e><m:lim>'+(c[1]||'')+'</m:lim></m:limLow>';
    case 'mover': {
      const mark=textOf(kids[1]||{}).trim();
      const chr=mark==='¯'?'¯':mark==='→'?'→':mark==='˙'?'˙':mark==='¨'?'¨':mark==='ˆ'?'ˆ':'ˆ';
      return '<m:acc><m:accPr><m:chr m:val="'+escXml(chr)+'"/></m:accPr><m:e>'+(c[0]||'')+'</m:e></m:acc>';
    }
    case 'munderover':
      return '<m:limUpp><m:e><m:limLow><m:e>'+(c[0]||'')+'</m:e><m:lim>'+(c[1]||'')+'</m:lim></m:limLow></m:e><m:lim>'+(c[2]||'')+'</m:lim></m:limUpp>';
    case 'mfenced': {
      const open=attr(node,'open','('), close=attr(node,'close',')'), sep=attr(node,'separators',',');
      let body='';
      kids.forEach((child,i)=>{if(i)body+=mathRun(sep[Math.min(i-1,sep.length-1)]||',','p');body+=mathNode(child);});
      return '<m:d><m:dPr><m:begChr m:val="'+escXml(open)+'"/><m:endChr m:val="'+escXml(close)+'"/></m:dPr><m:e>'+body+'</m:e></m:d>';
    }
    case 'mtable':
      return '<m:m><m:mPr><m:baseJc m:val="center"/></m:mPr>'+kids.filter(k=>local(k)==='mtr'||local(k)==='mlabeledtr').map(row=>'<m:mr>'+children(row).filter(cell=>local(cell)==='mtd').map(cell=>'<m:e>'+mathChildren(children(cell))+'</m:e>').join('')+'</m:mr>').join('')+'</m:m>';
    case 'mtr':
      return '<m:mr>'+kids.map(cell=>'<m:e>'+mathNode(cell)+'</m:e>').join('')+'</m:mr>';
    case 'mtd':
      return '<m:e>'+mathChildren(kids)+'</m:e>';
    case 'mmultiscripts':
    case 'none':
    case 'mprescripts':
      return mathChildren(kids);
    default:
      return mathChildren(kids);
  }
}
export function mathMLToOMML(node) {
  if (!node || local(node)!=='math') throw new TypeError('Expected a MathML <math> element.');
  return '<m:oMath>'+mathNode(node)+'</m:oMath>';
}

function crc32(bytes) {
  let crc=0xffffffff;
  for (const byte of bytes) {
    crc^=byte;
    for(let i=0;i<8;i++) crc=(crc&1)?(0xedb88320^(crc>>>1)):(crc>>>1);
  }
  return (crc^0xffffffff)>>>0;
}
export function makeZip(entries) {
  const encoder=new TextEncoder(), localParts=[], centralParts=[];
  // ZIP DOS timestamps must contain a valid calendar date. Zeroed date fields
  // are tolerated by some readers but rejected by Microsoft Word on some builds.
  const dosTime=0; // 00:00
  const dosDate=0x21; // 1980-01-01, the minimum valid DOS date.
  let offset=0;
  const u16=(view,pos,n)=>view.setUint16(pos,n,true);
  const u32=(view,pos,n)=>view.setUint32(pos,n>>>0,true);
  for (const [path,value] of entries) {
    const name=encoder.encode(path), data=typeof value==='string'?encoder.encode(value):value;
    const crc=crc32(data), local=new Uint8Array(30), lv=new DataView(local.buffer);
    u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,6,0x0800);u16(lv,8,0);u16(lv,10,dosTime);u16(lv,12,dosDate);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,name.length);
    localParts.push(local,name,data);
    const central=new Uint8Array(46),cv=new DataView(central.buffer);
    u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0x0800);u16(cv,10,0);u16(cv,12,dosTime);u16(cv,14,dosDate);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,name.length);u32(cv,42,offset);
    centralParts.push(central,name);
    offset+=30+name.length+data.length;
  }
  const centralSize=centralParts.reduce((n,p)=>n+p.length,0), end=new Uint8Array(22),ev=new DataView(end.buffer);
  u32(ev,0,0x06054b50);u16(ev,8,entries.length);u16(ev,10,entries.length);u32(ev,12,centralSize);u32(ev,16,offset);
  return new Blob([...localParts,...centralParts,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function parseDataImage(src) {
  const match=String(src||'').match(/^data:image\/(png|jpeg|jpg);base64,([a-z0-9+/=\s]+)$/i);
  if(!match)return null;
  const type=match[1].toLowerCase()==='jpg'?'jpeg':match[1].toLowerCase();
  const binary=atob(match[2].replace(/\s/g,''));
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return {type,bytes};
}
export function stripExamCheckboxGlyphs(value) {
  // Some exam HTML stores empty answer boxes as literal Unicode characters,
  // not as <input> elements. Strip these at the final Word-text boundary so
  // they cannot leak into any DOCX table/export path.
  return String(value??'').replace(/[□☐▢]/g,'');
}
function wordRun(value,format={}) {
  const text=stripExamCheckboxGlyphs(value);
  if(!text)return '';
  const props=[];
  if(format.bold)props.push('<w:b/>');
  if(format.italic)props.push('<w:i/>');
  if(format.underline)props.push('<w:u w:val="single"/>');
  if(format.strike)props.push('<w:strike/>');
  if(format.vert)props.push('<w:vertAlign w:val="'+format.vert+'"/>');
  if(format.color)props.push('<w:color w:val="'+format.color+'"/>');
  if(format.code)props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
  return '<w:r>'+(props.length?'<w:rPr>'+props.join('')+'</w:rPr>':'')+'<w:t xml:space="preserve">'+escXml(text)+'</w:t></w:r>';
}
function wordField(instruction, fallback='1') {
  return '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> '+instruction+' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>'+wordRun(fallback)+'<w:r><w:fldChar w:fldCharType="end"/></w:r>';
}
function wordParagraph(runs, options={}) {
  const p=[];
  if(options.style)p.push('<w:pStyle w:val="'+options.style+'"/>');
  if(options.keep)p.push('<w:keepNext/>');
  if(options.before!==undefined||options.after!==undefined||options.line!==undefined)p.push('<w:spacing'+(options.before!==undefined?' w:before="'+options.before+'"':'')+(options.after!==undefined?' w:after="'+options.after+'"':'')+(options.line!==undefined?' w:line="'+options.line+'" w:lineRule="'+(options.lineRule||'auto')+'"':'')+'/>');
  if(options.indent)p.push('<w:ind w:left="'+options.indent+'"/>');
  if(options.align)p.push('<w:jc w:val="'+options.align+'"/>');
  return '<w:p>'+(p.length?'<w:pPr>'+p.join('')+'</w:pPr>':'')+runs+'</w:p>';
}
export function layoutTable(rows,widths) {
  const safeWidths=widths.map(n=>Math.max(1,Math.floor(Number(n)||1)));
  const total=safeWidths.reduce((a,b)=>a+b,0);
  const nilBorders='<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
  const margins='<w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>';
  const grid='<w:tblGrid>'+safeWidths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
  const body=rows.map(row=>'<w:tr>'+safeWidths.map((width,i)=>{
    const content=row[i]||wordParagraph('');
    return '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+content+'</w:tc>';
  }).join('')+'</w:tr>').join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="'+total+'" w:type="dxa"/><w:tblLayout w:type="fixed"/>'+nilBorders+margins+'</w:tblPr>'+grid+body+'</w:tbl>';
}
export function mcqOptionsTable(optionRuns, optionTexts=[]) {
  // Match a printable exam layout: compact choices stay on one horizontal
  // line; lengthy mathematical/text choices use two columns to avoid
  // squeezing the formula or creating excessively tall narrow cells.
  const cells=Array.from({length:4},(_,i)=>wordParagraph(optionRuns[i]||'',{after:70}));
  const texts=Array.from({length:4},(_,i)=>String(optionTexts[i]??'').replace(/\\s+/g,' ').trim());
  const longest=Math.max(0,...texts.map(text=>text.length));
  const total=texts.reduce((sum,text)=>sum+text.length,0);
  if(longest<=30 && total<=96) {
    return layoutTable([[cells[0],cells[1],cells[2],cells[3]]],[2481,2481,2481,2483]);
  }
  return layoutTable([[cells[0],cells[1]],[cells[2],cells[3]]],[4963,4963]);
}
export function examQuestionParagraph(runs) {
  return wordParagraph(runs,{after:90,keep:true});
}

export function createWordDocx(html, options={}) {
  if (typeof DOMParser==='undefined') throw new Error('DOCX export requires a browser DOM parser.');
  const doc=new DOMParser().parseFromString(String(html||''),'text/html');
  const entries=[], imageRels=[], contentTypes=new Set(), warnings=[];
  let imageIndex=0, formulaCount=0, imageCount=0, unsupportedImages=0;
  const pageBreak='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  function imageDrawing(img) {
    const parsed=parseDataImage(attr(img,'src',''));
    if(!parsed){unsupportedImages++;warnings.push('Ảnh không nhúng dạng PNG/JPEG: '+(attr(img,'alt','ảnh ngoài')||'ảnh ngoài'));return wordRun('[Ảnh: '+(attr(img,'alt','ảnh ngoài')||'không thể nhúng URL ngoài')+']');}
    imageIndex++;
    const id='rIdImg'+imageIndex, ext=parsed.type==='jpeg'?'jpg':'png', name='image'+imageIndex+'.'+ext;
    entries.push(['word/media/'+name,parsed.bytes]);imageRels.push('<Relationship Id="'+id+'" Type="'+DOC_REL_NS+'/image" Target="media/'+name+'"/>');contentTypes.add(ext);
    imageCount++;
    let width=Number(attr(img,'width',0))||520, height=Number(attr(img,'height',0))||0;
    if(width>900)width=900;
    if(!height)height=Math.round(width*0.62);
    const cx=Math.round(width*9525),cy=Math.round(height*9525);
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+imageIndex+'" name="'+escXml(name)+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+imageIndex+'" name="'+escXml(name)+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function inline(node, fmt={}) {
    if(node.nodeType===3) {
      const raw=String(node.nodeValue||'');
      // Replace the generated fixed page-count label with Word's live NUMPAGES field.
      const match=raw.match(/(Đề thi có\\s*)\\d+(\\s*trang)/i);
      if(match)return wordRun(match[1],fmt)+wordField('NUMPAGES')+wordRun(match[2],fmt);
      return wordRun(raw,fmt);
    }
    if(node.nodeType!==1)return '';
    const tag=local(node);
    if(tag==='math') {formulaCount++;return mathMLToOMML(node);}
    if(tag==='annotation'||tag==='annotation-xml')return '';
    if(tag==='img')return imageDrawing(node);
    if(tag==='br')return '<w:r><w:br/></w:r>';
    // Exam papers are printed for students to mark by hand; do not export
    // browser checkbox/radio widgets as tiny square glyphs in Word.
    if(tag==='input')return '';
    const next={...fmt};
    if(tag==='b'||tag==='strong')next.bold=true;
    if(tag==='i'||tag==='em')next.italic=true;
    if(tag==='u')next.underline=true;
    if(tag==='s'||tag==='del'||tag==='strike')next.strike=true;
    if(tag==='sub')next.vert='subscript';
    if(tag==='sup')next.vert='superscript';
    if(tag==='code'||tag==='pre')next.code=true;
    if(tag==='a')next.underline=true;
    if(tag==='span'&&node.classList?.contains('exam-dots'))return wordRun(node.classList.contains('short')?'..............':'........................................');
    if(tag==='span'&&node.classList?.contains('word-num-pages'))return '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>'+wordRun('1')+'<w:r><w:fldChar w:fldCharType="end"/></w:r>';
    return children(node).map(child=>inline(child,next)).join('');
  }
  function answerGridXml(gridNode) {
    const descendants=Array.from(gridNode.querySelectorAll('*'));
    let head=descendants.find(node=>hasClass(node,'tf-answer-head'))||null;
    const rowNodes=descendants.filter(node=>hasClass(node,'tf-answer-row'));
    if(!head && !rowNodes.length){
      const direct=Array.from(gridNode.children||[]);
      head=direct.find(node=>hasClass(node,'tf-answer-head'))||null;
      for(const node of direct)if(hasClass(node,'tf-answer-row'))rowNodes.push(node);
    }
    const rows=[];
    if(head)rows.push(Array.from(head.children||[]));
    for(const row of rowNodes)rows.push(Array.from(row.children||[]));
    if(!rows.length)return '';
    const widths=[8188,899,899];
    const tableWidth=widths.reduce((sum,width)=>sum+width,0);
    const border='<w:tblBorders><w:top w:val="single" w:sz="5" w:color="8A96A8"/><w:left w:val="single" w:sz="5" w:color="8A96A8"/><w:bottom w:val="single" w:sz="5" w:color="8A96A8"/><w:right w:val="single" w:sz="5" w:color="8A96A8"/><w:insideH w:val="single" w:sz="4" w:color="C8D0DA"/><w:insideV w:val="single" w:sz="4" w:color="C8D0DA"/></w:tblBorders>';
    const grid='<w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
    const body=rows.map((cells,ri)=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+widths.map((width,ci)=>{
      const cell=cells[ci], para=wordParagraph(cell?(ci===0||ri===0?inline(cell):''):'',{align:ci===0?'left':'center',after:70});
      return '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:vAlign w:val="center"/>'+(ri===0?'<w:shd w:fill="E9EEF7"/>':'')+'</w:tcPr>'+para+'</w:tc>';
    }).join('')+'</w:tr>').join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="'+tableWidth+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblInd w:w="0" w:type="dxa"/>'+border+'</w:tblPr>'+grid+body+'</w:tbl>';
  }
  function tableXml(table) {
    const sourceRows=Array.from(table.rows||[]);
    if(!sourceRows.length)return '';
    // Some saved True/False questions store a), b), c), d) as separate
    // paragraphs inside one table row. Expand those paragraphs into physical
    // Word table rows so every statement gets its own checkbox pair.
    const rows=[];
    for (const sourceRow of sourceRows) {
      const cells=Array.from(sourceRow.cells||[]);
      const first=cells[0];
      const statementBlocks=first
        ? Array.from(first.children||[]).filter(el => /^(P|DIV|LI)$/i.test(el.tagName||'') && String(el.textContent||'').trim())
        : [];
      const isGroupedTfRow=cells.length===3 && statementBlocks.length>1 &&
        statementBlocks.some(el=>/^\s*[a-d]\s*[).]/i.test(String(el.textContent||'')));
      if (!isGroupedTfRow) { rows.push(sourceRow); continue; }
      const checkboxBlocks=cells.slice(1).map(cell=>Array.from(cell.children||[]).filter(el=>String(el.textContent||'').trim() || el.querySelector?.('input')));
      statementBlocks.forEach((statement,index)=>{
        const virtualRow={cells:[
          statement,
          checkboxBlocks[0]?.length===statementBlocks.length ? checkboxBlocks[0][index] : cells[1],
          checkboxBlocks[1]?.length===statementBlocks.length ? checkboxBlocks[1][index] : cells[2]
        ]};
        rows.push(virtualRow);
      });
    }
    // Detect the MCQ answer grid currently emitted by the exam preview as a
    // 2x2 HTML table (A/B on the first row, C/D on the second). Rebuild it as
    // one four-cell row when the four choices fit comfortably on one line.
    const mcqGrid = rows.length===2 &&
      rows.every(row=>Array.from(row.cells||[]).length===2) &&
      ['a','b','c','d'].every((label,index)=>{
        const cell=rows[Math.floor(index/2)]?.cells?.[index%2];
        const text=String(cell?.textContent||'').replace(/[\\s\\u00a0\\u200b]+/g,'').toLowerCase();
        return text.startsWith(label+'.') || text.startsWith(label+')');
      });
    if(mcqGrid) {
      const options=[rows[0].cells[0],rows[0].cells[1],rows[1].cells[0],rows[1].cells[1]];
      const optionLengths=options.map(cell=>String(cell?.textContent||'').replace(/\\s+/g,' ').trim().length);
      // Always keep A/B/C/D in one horizontal row for MCQ exports.
      // Long expressions may wrap inside their own cells, but must not force
      // the answer choices back into a 2x2 layout.
      rows.splice(0,rows.length,{cells:options});
    }
    const cols=Math.max(1,...rows.map(row=>Array.from(row.cells||[]).length));
    const firstCellText=String(rows[0]?.cells?.[0]?.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
    const isLessonPlan=hasClass(table,'lesson-plan-table')&&cols===2;
    const isTf=hasClass(table,'tf-answer-table') || (cols===3 && firstCellText.includes('nội dung mệnh đề') && String(rows[0]?.cells?.[1]?.textContent||'').replace(/\s+/g,' ').trim().toLowerCase()==='đúng' && String(rows[0]?.cells?.[2]?.textContent||'').replace(/\s+/g,' ').trim().toLowerCase()==='sai');
    const widths=isLessonPlan?[4980,4980]:isTf?[8188,899,899]:Array(cols).fill(Math.floor(9000/cols));
    const tableWidth=widths.reduce((sum,width)=>sum+width,0);
    const border='<w:tblBorders><w:top w:val="single" w:sz="8" w:color="1F2937"/><w:left w:val="single" w:sz="8" w:color="1F2937"/><w:bottom w:val="single" w:sz="8" w:color="1F2937"/><w:insideH w:val="single" w:sz="6" w:color="64748B"/><w:insideV w:val="single" w:sz="6" w:color="64748B"/></w:tblBorders>';
    // Lesson-plan tables need compact cell padding; wide vertical margins make
    // short teacher/student steps look like separate, oversized blocks in Word.
    const cellPad=isLessonPlan?35:100;
    const cellMargins='<w:tblCellMar><w:top w:w="'+cellPad+'" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="'+cellPad+'" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar>';
    const grid='<w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
    const body=rows.map((row,ri)=>'<w:tr><w:trPr>'+(ri===0?'<w:tblHeader w:val="true"/>':'')+'<w:cantSplit/></w:trPr>'+Array.from(row.cells||[]).map((cell,ci)=>{
      let cellBody;
      if(isTf)cellBody=wordParagraph(ri===0||ci===0?inline(cell):'',{align:ci===0?'left':'center',after:70,keep:ci===0&&ri<rows.length-1});
      else if(isLessonPlan&&ri===0)cellBody=wordParagraph(inline(cell,{bold:true,color:'FFFFFF'}),{align:'center',after:70});
      else cellBody=blockChildren(cell,{compact:isLessonPlan});
      if(!cellBody)cellBody=wordParagraph(inline(cell));
      const headerFill=isLessonPlan&&ri===0?'003B70':ri===0?'E9EEF7':null;
      return '<w:tc><w:tcPr><w:tcW w:w="'+(widths[ci]||Math.floor(9000/cols))+'" w:type="dxa"/><w:vAlign w:val="'+(isLessonPlan?'top':'center')+'"/>'+(headerFill?'<w:shd w:fill="'+headerFill+'"/>':'')+'</w:tcPr>'+cellBody+'</w:tc>';
    }).join('')+'</w:tr>').join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="'+tableWidth+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblInd w:w="0" w:type="dxa"/>'+cellMargins+border+'</w:tblPr>'+grid+body+'</w:tbl>';
  }
  function blockChildren(node, options={}) {
    return children(node).map(child=>block(child,options)).join('');
  }
  function hasVisibleBlockContent(node) {
    if(!node)return false;
    if(node.nodeType===3||node.nodeType===4)return !!String(node.nodeValue||'').trim();
    if(node.nodeType!==1)return false;
    const tag=local(node);
    if(tag==='math'||tag==='img')return true;
    return children(node).some(hasVisibleBlockContent);
  }
  function block(node, options={}) {
    if(node.nodeType===3) return String(node.nodeValue||'').trim()?wordParagraph(wordRun(node.nodeValue)): '';
    if(node.nodeType!==1)return '';
    const tag=local(node);
    // The browser preview uses CSS Grid/Flex for the exam header and choices.
    // Word does not retain those CSS layouts, so convert the important regions
    // to real OOXML tables and keep question text in one paragraph.
    if(node.classList?.contains('exam-paper-header')) {
      const unit=node.querySelector('.exam-paper-unit'), titleNode=node.querySelector('.exam-paper-title');
      const left=unit?blockChildren(unit):wordParagraph('');
      let right='';
      if(titleNode) {
        for(const child of children(titleNode)) {
          const childTag=local(child), raw=String(child.textContent||'').trim();
          if(!raw && !child.querySelector?.('math,img'))continue;
          if(childTag==='h1')right+=wordParagraph(inline(child),{align:'center',before:0,after:80,keep:true});
          else if(childTag==='h2')right+=wordParagraph(inline(child),{align:'center',after:50,keep:true});
          else right+=wordParagraph(inline(child),{align:'center',after:35});
        }
      }
      return layoutTable([[left,right]],[4963,4963]);
    }
    if(node.classList?.contains('exam-candidate')) {
      const left=node.querySelector(':scope > div'), code=node.querySelector('.exam-code');
      let right='';
      if(code) {
        const label=Array.from(code.childNodes||[]).filter(n=>n.nodeType===3).map(n=>n.nodeValue||'').join('').trim();
        const value=code.querySelector('strong')?.textContent||'';
        right=wordParagraph(wordRun(label+' '+value,{bold:true}),{align:'center',after:35});
      }
      return layoutTable([[left?blockChildren(left):wordParagraph(''),right]],[8000,1926]);
    }
    // Legacy grid markup is handled only for non-table containers. Semantic <table class="tf-answer-table"> must flow through tableXml(), preserving inline MathML in one paragraph per cell and fixed-width, non-splitting rows.
    if(tag!=='table' && (String(attr(node,'class','')).split(/\s+/).includes('tf-answer-table') || String(attr(node,'class','')).includes('tf-answer-table'))) return answerGridXml(node);
    if(node.classList?.contains('exam-options')) {
      const optionNodes=children(node).filter(n=>n.nodeType===1&&n.classList?.contains('exam-option'));
      const runs=optionNodes.map(option=>inline(option));
      const texts=optionNodes.map(option=>String(option.textContent||'').replace(/\\s+/g,' ').trim());
      return mcqOptionsTable(runs,texts);
    }
    if(node.classList?.contains('exam-question-text')) {
      return examQuestionParagraph(inline(node));
    }
    if(node.classList?.contains('exam-section-note')) {
      return wordParagraph(inline(node,{italic:true}),{after:90});
    }
    if(node.classList?.contains('exam-paper-footer')) {
      // Split the exam-end marker and candidate reminder into separate centered lines.
      const footerText=String(node.textContent||'').replace(/\\s+/g,' ').trim();
      const reminder='Thí sinh kiểm tra lại bài làm trước khi nộp.';
      const reminderAt=footerText.indexOf(reminder);
      if(reminderAt>=0) {
        const endLine=footerText.slice(0,reminderAt).trim();
        const reminderLine=footerText.slice(reminderAt).trim();
        return wordParagraph(wordRun(endLine),{align:'center',after:40})+
          wordParagraph(wordRun(reminderLine),{align:'center',after:80});
      }
      return wordParagraph(inline(node),{align:'center',after:80});
    }
    if(tag==='table')return tableXml(node);
    if(tag==='img')return wordParagraph(imageDrawing(node),{align:'center',after:100});
    if(/^h[1-6]$/.test(tag)) {
      const level=Number(tag.slice(1));
      return wordParagraph(inline(node),{style:'Heading'+level,before:level===1?260:160,after:100,keep:true,align:level===1?'center':'left'});
    }
    if(tag==='p') {
      // Markdown renderers can leave empty <p> nodes between every source line.
      // Do not serialize those nodes: they become large blank gaps inside DOCX cells.
      if(!hasVisibleBlockContent(node))return '';
      const display=!!node.querySelector?.('math[display="block"]');
      return wordParagraph(inline(node),options.compact
        ?{before:0,after:0,line:240,lineRule:'auto',align:display?'center':'left'}
        :{after:100,align:display?'center':'left'});
    }
    if(tag==='li')return wordParagraph(wordRun('• ') + inline(node),options.compact
      ?{indent:360,before:0,after:0,line:240,lineRule:'auto'}
      :{indent:360,after:60});
    if(tag==='hr')return wordParagraph(wordRun(' '),{after:options.compact?0:120});
    if(['body','html','section','article','main','header','footer','aside','div','ul','ol','blockquote','figure','figcaption'].includes(tag)) {
      let out='';
      if(tag==='section'&&node.classList?.contains('word-export-section')&&node.parentElement&&node.parentElement.tagName!=='BODY')out+=pageBreak;
      out+=blockChildren(node,options);
      return out;
    }
    if(options.compact&&!hasVisibleBlockContent(node))return '';
    return wordParagraph(inline(node),options.compact
      ?{before:0,after:0,line:240,lineRule:'auto'}
      :{after:80});
  }
  let body='';
  const top=doc.body;
  for(const node of children(top)) {
    if(node.nodeType===1&&node.classList?.contains('word-export-section')&&body)body+=pageBreak;
    body+=block(node);
  }
  if(!body)body=wordParagraph(wordRun('Không có nội dung để xuất.'));
  const title=escXml(options.title||'Đề thi');
  const docXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    +'<w:document xmlns:w="'+WORD_NS+'" xmlns:r="'+DOC_REL_NS+'" xmlns:m="'+MATH_NS+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="960" w:bottom="1020" w:left="960" w:footer="480"/></w:sectPr></w:body></w:document>';
  const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="'+WORD_NS+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style></w:styles>';
  const types=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'];
  if(contentTypes.has('png'))types.push('<Default Extension="png" ContentType="image/png"/>');
  if(contentTypes.has('jpg'))types.push('<Default Extension="jpg" ContentType="image/jpeg"/>');
  types.push('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
  entries.push(['[Content_Types].xml',types.join('')]);
  entries.push(['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="'+REL_NS+'"><Relationship Id="rId1" Type="'+DOC_REL_NS+'/officeDocument" Target="word/document.xml"/></Relationships>']);
  entries.push(['word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="'+REL_NS+'"><Relationship Id="rIdStyles" Type="'+DOC_REL_NS+'/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="'+DOC_REL_NS+'/settings" Target="settings.xml"/><Relationship Id="rIdFooter" Type="'+DOC_REL_NS+'/footer" Target="footer1.xml"/>'+imageRels.join('')+'</Relationships>']);
  entries.push(['word/styles.xml',styles]);
  entries.push(['word/settings.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="'+WORD_NS+'"><w:updateFields w:val="true"/></w:settings>']);
  // PAGE and NUMPAGES are Word fields, so the displayed count follows the
  // real pagination after Word lays out the completed document.
  const pageField = (instruction, fallback) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> '+instruction+' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>'+wordRun(fallback) + '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  entries.push(['word/footer1.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="'+WORD_NS+'"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+wordRun('Trang ') + pageField('PAGE','1') + wordRun('/') + pageField('NUMPAGES','1')+'</w:p></w:ftr>']);
  entries.push(['word/document.xml',docXml]);
  // Validate every XML part before packaging. A malformed XML part can produce
  // a ZIP that downloads successfully but Word refuses to open.
  if (typeof DOMParser === 'undefined') throw new Error('Không thể kiểm tra cấu trúc DOCX trên trình duyệt này.');
  for (const [path, value] of entries) {
    if (!path.endsWith('.xml') && !path.endsWith('.rels')) continue;
    const parsed = new DOMParser().parseFromString(String(value), 'application/xml');
    if (parsed.querySelector('parsererror') || !parsed.documentElement) {
      throw new Error('Cấu trúc XML không hợp lệ trong gói Word (' + path + '). Vui lòng thử lại; chưa tải file lỗi.');
    }
  }
  const blob=makeZip(entries);
  if (!blob || blob.size < 300 || blob.type !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    throw new Error('Gói DOCX chưa được tạo hoàn chỉnh. Vui lòng thử xuất lại.');
  }
  return {blob,formulaCount,imageCount,warnings,unsupportedImages,title:options.title||'Đề thi'};
}
