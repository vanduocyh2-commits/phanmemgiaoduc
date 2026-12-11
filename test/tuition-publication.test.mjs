import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {publishClassTuition,tuitionPublicationStatus} from '../portal-server.mjs';
const emptyState=()=>({_revision:1,classes:[]});

test('publishes a selected set of classes for one month and keeps publication current after payment bookkeeping changes',()=>{
  const d=emptyState();
  d.classes=[
    {id:'c1',name:'K8A',students:[{sbd:'S1',fees:{'Tháng 11/2026':{amount:120000,paidAmount:0,status:'Chưa đóng',calculation:{version:2,rate:40000,sessions:3}}}}]},
    {id:'c2',name:'K8B',students:[{sbd:'S2',fees:{'Tháng 11/2026':{amount:80000,paidAmount:0,status:'Chưa đóng',calculation:{version:2,rate:40000,sessions:2}}}}]}
  ];
  publishClassTuition(d,{role:'admin',username:'admin'},{classIds:['c1','c2','c1'],month:'Tháng 11/2026'});
  assert.equal(tuitionPublicationStatus(d,d.classes[0],'Tháng 11/2026'),true);
  assert.equal(tuitionPublicationStatus(d,d.classes[1],'Tháng 11/2026'),true);
  const record=d.classes[0].students[0].fees['Tháng 11/2026'];
  record.paidAmount=50000;
  record.paymentDate='2026-11-03';
  record.paymentNote='Tiền mặt';
  record.status='Chưa đóng';
  record.publishedToParents=true;
  record.publishedAt='2026-11-03T10:00:00.000Z';
  assert.equal(tuitionPublicationStatus(d,d.classes[0],'Tháng 11/2026'),true);
  record.amount=140000;
  assert.equal(tuitionPublicationStatus(d,d.classes[0],'Tháng 11/2026'),false);
});

test('tuition publication is admin-only and rejects empty, excessive, or unknown class selections',()=>{
  const d=emptyState();
  d.classes=[{id:'c1',name:'K8A',students:[]}];
  assert.throws(()=>publishClassTuition(d,{role:'teacher',username:'t'},{classId:'c1',month:'Tháng 11/2026'}),/quản lí/);
  assert.throws(()=>publishClassTuition(d,{role:'admin',username:'admin'},{classIds:[],month:'Tháng 11/2026'}),/Chọn từ 1 đến 100 lớp/);
  assert.throws(()=>publishClassTuition(d,{role:'admin',username:'admin'},{classId:'missing',month:'Tháng 11/2026'}),/Không tìm thấy/);
});
test('admin tuition publication uses one integrated panel inside the monthly ledger',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(html,/tuition-publication-ui\.js/);
  assert.doesNotMatch(server,/'\/tuition-publication-ui\.js'/);
  assert.match(html,/function initTuitionPublicationUI\(box\)/);
  assert.match(html,/table\.before\(box\);initTuitionPublicationUI\(box\)/);
  assert.match(html,/Duyệt công bố học phí/);
  assert.match(html,/id="tuition-publish-class"/);
  assert.match(html,/id="tuition-publish-inline-action"/);
  assert.doesNotMatch(html,/id="tuition-publish-widget"/);
  assert.match(html,/id="tuition-publication-history-items"/);
  assert.match(html,/id="fee-reminder-history-items"/);
  assert.ok(html.includes("const endpoint='/api/tuition/publications'"));
  assert.ok(html.includes("button?.addEventListener('click',publish)"));
  assert.ok(html.includes("load().catch(error=>"));
  assert.ok(html.includes("tuitionPublicationBound"));
  assert.ok(html.includes("cleanLegacyPublicationOverlays"));
  assert.ok(html.includes("observePublicationRoot(document)"));
});

test('student and parent portals expose and render only currently published tuition months',async()=>{
  const server=await readFile(new URL('../portal-server.mjs',import.meta.url),'utf8');
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  assert.ok(server.includes('out.tuitionPublishedMonths={};out.tuitionLatestPublishedMonths={};for(const c of out.classes){const publishedMonths=validPublishedTuitionMonths(d,c.id)'));
  assert.ok(server.includes('if(!publishedMonths.includes(month))delete st.fees[month]'));
  assert.ok(html.includes('state.tuitionPublishedMonths=view.tuitionPublishedMonths||{}'));
  assert.ok(html.includes('state.tuitionLatestPublishedMonths=view.tuitionLatestPublishedMonths||{}'));
  assert.ok(html.includes('state.tuitionPublicationPending=!!view.tuitionPublicationPending'));
  assert.ok(html.includes('const publishedMonths=state.tuitionPublishedMonths?.[c.id]'));
  assert.ok(html.includes('const visibleFeeMonths=Array.isArray(publishedMonths)?publishedMonths:[]'));
  assert.ok(!html.includes('state.tuitionPublicationPending?[]:Object.keys(s.fees||{})'));
  assert.ok(html.includes('visibleFeeMonths.filter(m=>Object.prototype.hasOwnProperty.call(s.fees||{},m))'));
  assert.ok(html.includes("const latestPublishedMonth=state.tuitionLatestPublishedMonths?.[c.id]||'';const hasPublishedMonth=!!latestPublishedMonth"));
  assert.ok(html.includes('const currentFee=hasPublishedMonth?s.fees?.[latestPublishedMonth]||null:null'));
  assert.ok(html.includes("!hasPublishedMonth?{label:'Chưa công bố',detail:'Trung tâm chưa công bố tháng học phí nào',tone:'neutral'}"));
  assert.ok(html.includes("Học phí · ${esc(latestPublishedMonth||'Chưa công bố')}"));
  assert.ok(html.includes("${hasPublishedMonth?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-700'}"));
  assert.ok(server.includes('function latestValidPublishedTuitionMonth(d,classId)'));
  assert.ok(server.includes('out.tuitionLatestPublishedMonths[c.id]=latestValidPublishedTuitionMonth(d,c.id)'));
  assert.ok(html.includes('state.tuitionLatestPublishedMonths?.[c.id]||\'\''));
});
