import {renderArtifact} from "./agentHarness/deliverable.js";
import { assistantCapabilities } from './agentHarness/assistantCapabilities.js';
import { runRuleOccurrence } from './assistantAutomation/worker.js';
import { createTaskWorkflow } from './agentHarness/runTaskWorkflow.js';
import { createTaskWorkflowStore } from './agentHarness/taskWorkflowStore.js';
import { createAssistantDecider } from './agentHarness/readHarnessDecider.js';

export function assistantEnabled(actorId) {
  return process.env.GENERAL_ASSISTANT_ENABLED === '1' && (!process.env.GENERAL_ASSISTANT_USERS || process.env.GENERAL_ASSISTANT_USERS.split(',').includes(actorId));
}
export function createGeneralAssistant({db,decide,context={}}) {
  const usage={logicalCalls:0,promptTokens:0,completionTokens:0,totalTokens:0,missingUsage:false,models:[]};
  const onUsage=({usage:report,model})=>{
    usage.logicalCalls++;if(model&&!usage.models.includes(model))usage.models.push(model);
    if(!report){usage.missingUsage=true;return;}
    usage.promptTokens+=Number(report.prompt_tokens)||0;usage.completionTokens+=Number(report.completion_tokens)||0;usage.totalTokens+=Number(report.total_tokens)||(Number(report.prompt_tokens)||0)+(Number(report.completion_tokens)||0);
  };
  const runtimeContext={...context,onUsage,usageSummary:usage};
  const catalog=assistantCapabilities(db);
  const workflow = createTaskWorkflow({store:createTaskWorkflowStore(db,{requestKey:context.requestKey,requestLeaseToken:context.requestLeaseToken}),capabilities:catalog,
    decide:decide ?? createAssistantDecider({context,onUsage}),allowContent:true,context:runtimeContext});
  return async input => {
    if(input.type === "trigger")return runRuleOccurrence(db,input);
    const outcome=await workflow(input);
    return {...outcome,usage};
  };
}
export function presentOutcome(outcome) {
  if(outcome.status==='completed' && outcome.receipt?.status==='queued')return `浏览器执行单已排队，尚未核实启动；可在执行单中查看或重新发起办理。执行单：${outcome.receipt.executionId}`;
  if(outcome.status==='completed' && outcome.receipt?.status==='started')return `浏览器执行单已启动，网页事项的结果将另行回报。执行单：${outcome.receipt.executionId}`;
  if(outcome.status==='completed'){
    if(outcome.reply)return outcome.reply;
    if(outcome.receipt?.rule)return `${outcome.receipt.rule.enabled?'已启用':'已保存并停用'}规则：${outcome.receipt.rule.title}。`;
    if(outcome.receipt?.record)return `已完成：${outcome.receipt.record.title??'记录更新'}。`;
    return outcome.receipt?.summary??'操作结果已核实。';
  }
  if(outcome.status==='awaiting_input') return `${outcome.artifact?renderArtifact(outcome.artifact)+"\n\n":""}${outcome.question}`;
  if(outcome.status==='awaiting_confirmation') return `${outcome.artifact?renderArtifact(outcome.artifact)+"\n\n":""}请核对这项变化后确认：\n\n${outcome.proposal.preview?.summary??outcome.proposal.preview?.markdown??"请检查预览中的操作内容。"}`;
  if(outcome.status==='unverified') return '操作结果待核实，请勿重复提交。';
  return `${outcome.artifact?renderArtifact(outcome.artifact)+"\n\n":""}${outcome.factsReply?"本次读取记录：\n"+outcome.factsReply+"\n\n":""}本轮尚未完成：${outcome.code ?? 'UNKNOWN'}。请调整要求后继续。`;
}
