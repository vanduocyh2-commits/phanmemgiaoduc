import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyChanges,recordExamEvents} from '../portal-server.mjs';
import {readFile} from 'node:fs/promises';

const cumulative=[0,.1,.25,.5,1];
const equal=[0,.25,.5,.75,1];

function seeded(curve,correctCount){
 const d=emptyState('password123');
 d.classes=[{id:'c',name:'10A',teacherId:'t',students:[{sbd:'S1',name:'An',fees:{}}]}];
 const question={id:'tfq',type:'tf',points:1,text:'Đúng/Sai',statements:['a','b','c','d'],tfAnswers:['Đúng','Đúng','Đúng','Đúng'],answer:'ĐĐĐĐ'};
 const snapshot={id:'e',owner:'gv',title:'TF exam',grade:'10',questions:[question],tfScoring:curve,presentation:{code:'101'}};
 d.learningExams=[structuredClone(snapshot)];
 d.assignments=[{id:'a',examId:'e',classId:'c',codePolicy:'automatic',assessmentType:'test',gradingMode:'auto',snapshot,students:['S1']}];
 applyChanges(d,{role:'student',cid:'c',sbd:'S1'},{learningAttempts:{upsert:[{id:'attempt-1',assignmentId:'a',classId:'c',sbd:'S1',examCode:'101',answers:{}}],remove:[]}});
 const answers=Array.from({length:4},(_,i)=>i<correctCount?'Đ':'S').join('');
 recordExamEvents(d,{role:'student',cid:'c',sbd:'S1'},{assignmentId:'a',attemptId:'attempt-1',events:[1,2,3,4].map(n=>({id:'event-'+n,reason:'tab_hidden'})),answers:{tfq:answers}});
 return d.learningSubmissions[0]?.score;
}

test('cumulative True/False curve awards 0, 0.1, 0.25, 0.5 and 1 point',()=>{
 for(let n=0;n<=4;n++)assert.equal(seeded(cumulative,n),cumulative[n],`${n} correct statements`);
});

test('equal True/False curve awards 0, 0.25, 0.5, 0.75 and 1 point',()=>{
 for(let n=0;n<=4;n++)assert.equal(seeded(equal,n),equal[n],`${n} correct statements`);
});

test('teacher exam UI exposes both scoring modes in direct, uploaded and question-bank configuration',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/Tính điểm lũy kế/);
 assert.doesNotMatch(html,/\\.tf-scoring-panel\\{display:none!important\\}/,'True/False scoring controls must not be hidden by CSS');
 assert.match(html,/Không lũy kế · chia đều/);
 assert.match(html,/tfScoringPanel\(\).*?tfScoringPanel\(\)/s);
 const matrix=html.slice(html.indexOf('function matrixPanel()'),html.indexOf('function readMatrixRatios()'));
 assert.ok(matrix.indexOf('${tfScoringPanel()}')<matrix.indexOf('<div class="matrix-quick">'),'True/False scoring selector must appear before matrix inputs');
 assert.match(html,/tfScoringPanel\(\)\+'<div class="bank-matrix-toolbar">/);
 assert.match(html,/\$\{tfScoringPanel\(\)\}<label>Chấm bài/);
 assert.match(html,/tfScoringMode==='equal'\)return equalTfCurve/);
});
