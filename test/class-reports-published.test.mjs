import {test} from 'node:test';import assert from 'node:assert/strict';import {inflateRawSync} from 'node:zlib';
import {buildClassReport} from '../class-reports.mjs';import {emptyState} from '../portal-server.mjs';import {setTuition} from '../tuition.mjs';
function unzip(b){const files={};let i=0;while(b.readUInt32LE(i)===0x04034b50){const method=b.readUInt16LE(i+8),len=b.readUInt32LE(i+18),nl=b.readUInt16LE(i+26),el=b.readUInt16LE(i+28),name=b.subarray(i+30,i+30+nl).toString(),start=i+30+nl+el,data=b.subarray(start,start+len);files[name]=(method===8?inflateRawSync(data):data).toString();i=start+len;}return files;}
test('published tuition export is limited to the signed-in family member and published month',()=>{
 const d=emptyState('admin-test-123456'),month='Tháng 11/2026';
 d.classes=[{id:'c1',name:'8A',teacherId:'t1',students:[{sbd:'0001',name:'Student one',fees:{},attendanceRecords:[]},{sbd:'0009',name:'Secret student',fees:{},attendanceRecords:[]} ]},{id:'c2',name:'8B',teacherId:'t2',students:[{sbd:'0002',name:'Other',fees:{},attendanceRecords:[]}]}];
 setTuition(d.classes[0].students[0],month,{rate:40000,photo:10000});
 const parent={role:'parent',cid:'c1',sbd:'0001'};
 const report=buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0001',publishedMonths:[month]});
 const files=unzip(report.bytes),sheet=files['xl/worksheets/sheet1.xml'];
 assert.match(sheet,/0001/);
 assert(!Object.values(files).some(value=>value.includes('Secret student')));
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0001',publishedMonths:[]}),/quyền/);
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c2'],month,studentSbd:'0001',publishedMonths:[month]}),/quyền/);
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0009',publishedMonths:[month]}),/quyền/);
});
