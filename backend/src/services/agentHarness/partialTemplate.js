import {z} from 'zod';
import {normalizeArtifact} from './deliverable.js';
const text=z.string().trim().min(1).max(200),key=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/);
const schema=z.object({columns:z.array(z.object({key,label:text,role:z.enum(['example','suggestion','input'])}).strict()).min(1).max(30),rows:z.array(z.object({example:text,suggestions:z.record(z.string().max(3000)).default({})}).strict()).min(1).max(200)}).strict();
// Missing account facts stay absent. User-fill cells are generated empty, while
// examples and recommendations are visibly separate from account observations.
export function createPartialTemplate(raw){
 const view=schema.parse(raw),keys=view.columns.map(c=>c.key);
 if(new Set(keys).size!==keys.length||view.columns.filter(c=>c.role==='example').length!==1||!view.columns.some(c=>c.role==='input'))throw new Error('Invalid template roles');
 const suggested=new Set(view.columns.filter(c=>c.role==='suggestion').map(c=>c.key));
 if(view.rows.some(r=>Object.keys(r.suggestions).some(k=>!suggested.has(k))))throw new Error('Unknown suggestion column');
 return normalizeArtifact({kind:'table',title:'通用模板（未读取账户记录）',columns:view.columns.map(c=>c.role==='example'?'示例项目':`${c.role==='input'?'待填':'建议'}：${c.label}`),rows:view.rows.map(r=>view.columns.map(c=>c.role==='example'?r.example:c.role==='input'?'':r.suggestions[c.key]??'')),notes:'假设为常见使用场景，项目和建议仅为通用示例，请按实际用量调整，不代表实际账户记录；实际值与个人偏好留空，需补充来源后才能核实。'});
}
