import {stableHash} from './assistantReplay.js';
// Operational metadata only. Prompt text, contracts' prose and tool payloads
// remain in access-controlled workflow state, not in the log index.
export function summarizeAssistantRun(outcome){
 return {schemaVersion:1,...outcome.diagnostics,taskId:outcome.taskId,runId:outcome.runId,revision:outcome.revision,status:outcome.status,code:outcome.code??null,operationId:outcome.operationId??null,
  contractVersion:outcome.contract?stableHash(outcome.contract):null,
  requirementSources:[...new Set((outcome.contract?.requirements??[]).map(r=>r.source))],
  modelCalls:outcome.modelCalls??0,toolCalls:outcome.toolCalls??0,
  steps:(outcome.trace??[]).map(({step,type,tool,code,observationId,evidenceIds,checker,reasonCode,field})=>({step,type,tool,code,observationId,evidenceIds,checker,reasonCode,field}))};
}
export function logAssistantRun(outcome){console.log('[assistantRun]',JSON.stringify(summarizeAssistantRun(outcome)));}
