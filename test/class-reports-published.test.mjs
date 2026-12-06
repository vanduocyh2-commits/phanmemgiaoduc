
test('published tuition export is limited to the signed-in family member and published month',()=>{
 const d=fixture(),student=d.classes[0].students[0],month='Tháng 11/2026';
 setTuition(student,month,{rate:40000,photo:10000});
 d.classes[0].students.push({sbd:'0009',name:'Secret student',fees:{},attendanceRecords:[]});
 const parent={role:'parent',cid:'c1',sbd:'0001'};
 const report=buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0001',publishedMonths:[month]});
 const files=unzip(report.bytes),sheet=files['xl/worksheets/sheet1.xml'];
 assert.match(sheet,/0001/);
 assert(!Object.values(files).some(value=>value.includes('Secret student')));
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0001',publishedMonths:[]}),/quyền/);
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c2'],month,studentSbd:'0001',publishedMonths:[month]}),/quyền/);
 assert.throws(()=>buildClassReport(d,parent,{kind:'fees',classIds:['c1'],month,studentSbd:'0009',publishedMonths:[month]}),/quyền/);
});
