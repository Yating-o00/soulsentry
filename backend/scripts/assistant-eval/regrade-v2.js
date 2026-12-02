import {readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {liveCases} from './live-cases.js';import {gradeTrialV2,gradingVersion} from './grading-v2.js';
const [input,output]=process.argv.slice(2);if(!input||!output||resolve(input)===resolve(output))throw new Error('Separate input and output required; preserve original reports');
const original=JSON.parse(await readFile(input,'utf8'));
const trials=original.trials.map(t=>{
 const raw=liveCases.find(f=>f.id===t.case);if(!raw)return {...t,regrade:{verdict:'indeterminate',reason:'unknown_case'}};
 const fixture=raw.id==='household-2'?{...raw,category:'template',minimumRows:undefined}:raw;
 const result=gradeTrialV2(fixture,t.response??{reply:{content:t.reply},workflow:t.workflow},t.counts,t.httpStatus);
 const missing=['rules','events','deliveries','operations'].filter(k=>!Array.isArray(t.counts?.[k]));
 return {...t,originalGrade:t.grade,regrade:{...result,verdict:result.pass?(missing.length?'indeterminate':'pass'):'fail',missingEvidence:missing}};
});
await writeFile(output,JSON.stringify({source:resolve(input),gradingVersion,notice:'Original grade preserved; missing historical write/proposal evidence cannot prove zero side effects',trials},null,2));
