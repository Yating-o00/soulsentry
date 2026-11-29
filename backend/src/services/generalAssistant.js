import { createCapabilities } from './agentHarness/createCapabilities.js';
import { scheduleCapabilities } from './agentHarness/scheduleCapabilities.js';
import { runRuleOccurrence } from './assistantAutomation/worker.js';
import { automationCapabilities } from './assistantAutomation/capabilities.js';
import { createTaskWorkflow } from './agentHarness/runTaskWorkflow.js';
import { createTaskWorkflowStore } from './agentHarness/taskWorkflowStore.js';
import { createAssistantDecider } from './agentHarness/readHarnessDecider.js';
import { ownedTaskCapabilities } from './agentHarness/taskCapabilities.js';

export function assistantEnabled(actorId) {
  return process.env.GENERAL_ASSISTANT_ENABLED === '1' && (!process.env.GENERAL_ASSISTANT_USERS || process.env.GENERAL_ASSISTANT_USERS.split(',').includes(actorId));
}
export function createGeneralAssistant({db,decide,context={}}) {
  const workflow = createTaskWorkflow({store:createTaskWorkflowStore(db,{requestKey:context.requestKey}),capabilities:[...ownedTaskCapabilities(db),...automationCapabilities(db),...scheduleCapabilities(db),...createCapabilities(db)],
    decide:decide ?? createAssistantDecider({context}),allowContent:true,context});
  return input => input.type === "trigger" ? runRuleOccurrence(db,input) : workflow(input);
}
export function presentOutcome(outcome) {
  if(outcome.status==='completed') return outcome.reply ?? `操作已核实。\n\n${JSON.stringify(outcome.receipt)}`;
  if(outcome.status==='awaiting_input') return outcome.question;
  if(outcome.status==='awaiting_confirmation') return `请核对这项变化后确认：\n\n${JSON.stringify(outcome.proposal.preview)}`;
  if(outcome.status==='unverified') return '操作结果待核实，请勿重复提交。';
  return `本轮尚未完成：${outcome.code ?? 'UNKNOWN'}。请调整要求后继续。`;
}
