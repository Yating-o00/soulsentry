import { z } from 'zod';

// Content is an output, not an external action. Accounts and receipts remain
// tool-backed; table cells may deliberately be empty.
export const artifactSchema = z.discriminatedUnion('kind', [
  z.object({ kind:z.literal('document'), title:z.string().min(1).max(200), body:z.string().min(1).max(100000) }).strict(),
  z.object({ kind:z.literal('table'), title:z.string().min(1).max(200), columns:z.array(z.string().min(1).max(200)).min(1).max(30), rows:z.array(z.array(z.string().max(10000))).min(1).max(500), notes:z.string().max(10000).default('') }).strict(),
]);
export function normalizeArtifact(raw) {
  const value=raw&&typeof raw==='object'?{...raw}:raw;
  if(value&&['new','edit'].includes(value.disposition))delete value.disposition;
  const artifact = artifactSchema.parse({kind:value?.kind ?? (value?.rows ? 'table' : 'document'),...value});
  if(artifact.kind==='table'){
    if(artifact.rows.some(row=>row.length>artifact.columns.length))throw Object.assign(new Error('Invalid table width'),{code:'INVALID_ARTIFACT'});
    artifact.rows=artifact.rows.map(row=>[...row,...Array(artifact.columns.length-row.length).fill('')]);
  }
  return artifact;
}
const cell = value => value.replace(/\|/g,'\\|').replace(/\r?\n/g,'<br>');
export function renderArtifact(artifact) {
  if(artifact.kind==='document') return `## ${artifact.title}\n\n${artifact.body}`;
  return `## ${artifact.title}\n\n| ${artifact.columns.map(cell).join(' | ')} |\n| ${artifact.columns.map(()=>'---').join(' | ')} |\n${artifact.rows.map(row=>`| ${row.map(cell).join(' | ')} |`).join('\n')}\n\n${artifact.notes}`;
}

export const editsSchema=z.array(z.object({row:z.number().int().nonnegative(),column:z.number().int().nonnegative(),value:z.string().max(10000)}).strict()).min(1).max(500);
export function editArtifact(current,rawEdits,appendRows=[],{verifiedSource=false}={}) {
  if(current?.kind!=='table')throw new Error('A table is required');
  const edits=rawEdits?.length?editsSchema.parse(rawEdits):[], artifact=structuredClone(current),seen=new Set();
  for(const {row,column,value} of edits){
    if(current.provenance?.columns[column]?.role==='source'&&!verifiedSource)throw new Error('Source cells are read-only; update the original record');
    const key=`${row}:${column}`;
    if(row>=artifact.rows.length||column>=artifact.columns.length||seen.has(key))throw new Error('Invalid or duplicate cell');
    seen.add(key);artifact.rows[row][column]=value;
  }
  if(!Array.isArray(appendRows)||appendRows.length>100||appendRows.some(row=>!Array.isArray(row)||row.length!==artifact.columns.length||row.some(value=>typeof value!=="string"||value.length>10000)))throw new Error('Invalid appended rows');
  if(!edits.length&&!appendRows.length)throw new Error('No changes');
  if(current.provenance&&appendRows.length)throw new Error('New source rows require a new verified view');
  artifact.rows.push(...appendRows);
  return artifact;
}

// A conservative output guard for explicit completion/account assertions. This
// is supplemental: open prose still needs semantic evals; actual action state
// is rendered solely from server receipts.
export function hasUnverifiedClaims(artifact) {
  const clauses=renderArtifact(artifact).replace(/[“「][^”」]*[”」]/g,'').replace(/(?:不是|并非|不等于|不代表)\s*(?:已经?|成功)(?:为你|替你|帮你)?(?:启用|购买|下单|保存|创建|安排|发送|提交|开通)/g,'').split(/[。！!\n，,；;]|(?:但是|但|不过|然而)/);
  const text=clauses.filter(clause=>!/(?:尚未|没有|未能|无法|未成功|未提交|失败)/.test(clause)).join('。');
  return /(?:已经?|成功)(?:为你|替你|帮你)?(?:启用|购买|下单|保存|创建|安排|发送|提交|开通)|(?:你(?:家|的)?(?:上次|目前|当前)|您(?:上次|目前|当前)|你家).{0,40}(?:购买|库存(?:为|是)|还剩|花了|余额)|your (?:last purchase|current (?:inventory|balance)) (?:was|is)|\b(?:I(?:'ve| have)?|we(?:'ve| have)?) (?:enabled|purchased|ordered|submitted|sent)\b/i.test(text);
}
