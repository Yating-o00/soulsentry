import {createPartialTemplate} from './partialTemplate.js';
import {createGroundedView,editGroundedView} from './groundedView.js';
import { contractSchema } from "./contract.js";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { invokeCapability } from "./capability.js";
import { normalizeArtifact, renderArtifact, editArtifact, hasUnverifiedClaims } from "./deliverable.js";
import { timeLatencyStage } from "../conversationLatency.js";

const MAX_STEPS = 12;
const RUN_TIMEOUT_MS = 90_000;
const id = z.string().min(1).max(128);
const decisionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("call"), tool: id, args: z.record(z.unknown()) }),
  z.object({ type: z.literal("ask"), question: z.string().trim().min(1).max(3000), choices: z.array(id).max(20).optional(),reasonCode:z.enum(["NECESSARY_INPUT","MISSING_CAPABILITY_INPUT","MISSING_SOURCE","AMBIGUOUS_TARGET","CONFLICTING_REQUIREMENTS"]).default("NECESSARY_INPUT"),field:z.string().regex(/^[a-zA-Z_]{1,64}$/).optional(),blockingAction:id.optional() }),
  z.object({ type: z.literal("propose"), artifact:z.unknown().optional(),notes:z.string().max(10000).optional(), tool: id, args: z.record(z.unknown()), evidenceIds: z.array(id).max(MAX_STEPS).default([]) }),
  z.object({
    type: z.literal("finish"), reply: z.string().trim().min(1).max(100000),
    kind: z.enum(["content", "grounded"]).optional(), partial:z.boolean().optional(),questionKind:z.enum(["required","optional"]).default("required"),question:z.string().min(1).max(3000).optional(), disposition:z.enum(["new","edit"]).optional(), artifact: z.unknown().optional(),templateView:z.unknown().optional(),notes:z.string().max(10000).optional(),groundedView:z.unknown().optional(),factPatches:z.unknown().optional(),factBindings:z.unknown().optional(), edits:z.unknown().optional(),appendRows:z.unknown().optional(),
    evidenceIds: z.array(id).max(MAX_STEPS).default([]),
    facts: z.array(z.record(z.unknown())).max(50).optional(),
  }),
]);

function callKey(tool, args) {
  return JSON.stringify([tool, args], (_key, value) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]));
    }
    return value;
  });
}

function grounded(decision, observations) {
  const cited = decision.evidenceIds.map((id) => observations.find((entry) => entry.id === id && entry.result.ok));
  if (cited.some((entry) => !entry)) return false;
  const records = cited.flatMap(({ result }) => result.data);
  return (decision.facts ?? []).every((fact) => {
    const entries = Object.entries(fact);
    return entries.length > 0 && records.some((record) => record && typeof record === "object"
      && entries.every(([key, value]) => Object.hasOwn(record, key) && isDeepStrictEqual(record[key], value)));
  });
}

function groundedChoices(choices, observations) {
  if (!choices?.length) return true;
  const observedIds = new Set(observations.flatMap(({ result }) => result.ok ? result.data : []).map((record) => record?.id));
  return choices.every((choice) => observedIds.has(choice));
}

export async function withSignal(operation, signal) {
  signal.throwIfAborted();
  let onAbort;
  const aborted = new Promise((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([aborted, Promise.resolve().then(() => {
      signal.throwIfAborted();
      return operation();
    })]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

function toolFailure(error) {
  const code = String(error?.code ?? "").toUpperCase();
  if (code === "FORBIDDEN" || code === "PRECONDITION_CHANGED") return code;
  if (error?.name === "ZodError") return "INVALID_ARGUMENTS";
  return "TOOL_FAILURE";
}

export function runReadHarness(options) {
  return runHarnessDecision({ ...options, allowProposal: false });
}

/** Writes enter this loop solely as proposals. Applying them requires a separate confirm request. */
export async function runHarnessDecision({ actorId, taskId, input, continuation, capabilities = [], decide, maxSteps = 6, signal, allowProposal = false, allowContent = false, context = {} }) {
  const runId = randomUUID();
  const validTaskId = id.safeParse(taskId).success;
  const currentTaskId = validTaskId ? taskId : randomUUID();
  const trace = [];
  let contract=continuation?.contract;
  let modelCalls = 0;
  let toolCalls = 0;
  const outcome = (status, details) => ({ taskId: currentTaskId, runId, status, ...(contract?{contract}:{}), ...(safeArtifact?{artifact:safeArtifact,disposition:safeDisposition}:{}), ...details, modelCalls, toolCalls, trace });
  let processingDecision=false,repairs=0,feedback,safeArtifact,safeDisposition;
  const previewLocks=new Set();
  let actionAuthority,sawCurrentContract=false;
  const repairable=new Set(['INVALID_CONTRACT','INVALID_DECISION','MISSING_EVIDENCE','INVALID_CONTENT_CLAIMS','UNVERIFIED_CLAIM','MISSING_ARTIFACT','MISSING_OPERATION','INVALID_ARTIFACT','PATCH_REQUIRED','ACTION_NOT_REQUESTED','AMBIGUOUS_ACTION_STAGE']);
  const checkerFor=code=>({INVALID_CONTRACT:'contract_schema',INVALID_DECISION:'decision_schema',MISSING_EVIDENCE:'evidence_policy',INVALID_CONTENT_CLAIMS:'content_source_separation',UNVERIFIED_CLAIM:'unverified_claim_guard',PATCH_REQUIRED:'edit_protocol',ACTION_NOT_REQUESTED:'action_contract_scope',AMBIGUOUS_ACTION_STAGE:'action_stage_binding',STAGE_ESCALATION:'preview_stage_lock',NO_PROGRESS:'progress_guard',MODEL_FAILURE:'model_transport'}[code]??'decision_validation');
  const blocked = (code,details={}) => {
    if(processingDecision&&allowContent&&repairable.has(code)&&repairs<1)throw Object.assign(new Error(code),{decisionRepair:true,code,...details});
    if(allowContent)trace.push({type:'blocked',code,checker:checkerFor(code)});
    return outcome('blocked',{code,...(safeArtifact?{artifact:safeArtifact,disposition:safeDisposition,partial:true,retryable:true}:{} )});
  };
  if (typeof actorId !== "string" || !actorId.trim()) return blocked("UNAUTHENTICATED");
  if (typeof input !== "string" || !input.trim() || (taskId !== undefined && !validTaskId)) return blocked("INVALID_INPUT");
  if (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > MAX_STEPS) return blocked("INVALID_STEP_BUDGET");

  const visible = capabilities.filter((capability) => capability.modelInput && (capability.effect === "read"
    || (allowProposal && typeof capability.prepare === "function" && typeof capability.verify === "function")));
  const registry = new Map(visible.map((capability) => [capability.name, capability]));
  if (registry.size !== visible.length) return blocked("DUPLICATE_CAPABILITY");
  const tools = visible.map(({ name, description, effect, modelInput,outputFields,deliveryKind,requiresEvidence,evidenceFrom }) => ({
    name, description,...(allowContent?{deliveryKind,requiresEvidence,evidenceFrom}:{}),input: modelInput,...(outputFields?{outputFields}:{}), ...(allowProposal ? { effect } : {}),
  }));
  function matches(deliverable,capability){
    if(deliverable.capability)return deliverable.capability===capability.name&&deliverable.kind===capability.deliveryKind;
    return deliverable.kind===capability.deliveryKind&&visible.filter(c=>c.effect==='write'&&c.deliveryKind===deliverable.kind).length===1;
  }
  const runStarted=performance.now();
  const deadline = AbortSignal.timeout(RUN_TIMEOUT_MS);
  const activeSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const cancelled = () => blocked(activeSignal.reason?.name === "TimeoutError" ? "RUN_TIMEOUT" : "RUN_ABORTED");
  const observations = [];
  const attempted = new Set();

  for (let step = 1; step <= maxSteps; step += 1) {
    let raw;
    try {
      raw = await timeLatencyStage("harness_decision", () => withSignal(() => {
        modelCalls += 1;
        return decide({ input, continuation: structuredClone(continuation), capabilities: structuredClone(tools), observations: structuredClone(observations), feedback,remainingMs:Math.max(0,RUN_TIMEOUT_MS-(performance.now()-runStarted)),signal: activeSignal });
      }, activeSignal));
    } catch(error) {
      if(allowContent&&!activeSignal.aborted&&error.code==='PLAN_JSON'&&repairs<1&&step<maxSteps){
        repairs++;feedback={code:'PLAN_JSON',instruction:'上次响应不是有效JSON。只输出一个完整JSON决策对象，不含解释或Markdown围栏；复用已有观察。'};
        trace.push({step,type:'repair',code:'PLAN_JSON',checker:'model_json'});continue;
      }
      return activeSignal.aborted ? cancelled() : blocked(feedback?.code??(["OUTPUT_LIMIT","INPUT_LIMIT","MODEL_BUDGET_EXHAUSTED"].includes(error.code)?error.code:"MODEL_FAILURE"));
    }
    if (activeSignal.aborted) return cancelled();
    processingDecision=true;
    try {
    if(allowContent && raw?.contract){
      const checked=contractSchema.safeParse(raw.contract);
      if(!checked.success)return blocked("INVALID_CONTRACT",{field:checked.error.issues[0]?.path.join('.'),allowedCorrection:'按契约schema修正该字段，不改变用户目标或把预览升级为执行。'});
      const next={...checked.data,deliverables:checked.data.deliverables.map(d=>{const cap=registry.get(d.capability);return cap?.effect==='write'&&d.kind==='operation'?{...d,kind:cap.deliveryKind}:d;})};
      const permissions=new Map(visible.filter(c=>c.effect==='write').map(c=>[c.name,next.deliverables.filter(d=>matches(d,c)&&['preview','execute'].includes(d.stage))]).filter(([,d])=>d.length===1).map(([name,d])=>[name,d[0].stage]));
      if(actionAuthority&&[...permissions].some(([name,stage])=>stage==='execute'&&actionAuthority.get(name)!=='execute'))return blocked('ACTION_SCOPE_ESCALATION');
      actionAuthority??=permissions;sawCurrentContract=true;
      if(next.deliverables.some(d=>d.stage==='execute'&&visible.some(c=>previewLocks.has(c.name)&&matches(d,c))))return blocked('STAGE_ESCALATION');
      for(const d of next.deliverables.filter(d=>d.stage==='preview'))for(const c of visible.filter(c=>c.effect==='write'&&matches(d,c)))previewLocks.add(c.name);
      contract=next;
    }
    const parsed = timeLatencyStage("validation", () => decisionSchema.safeParse(raw), "decision_schema", (result) => result.success);
    if (!parsed.success) return blocked("INVALID_DECISION");
    const decision = parsed.data;


    if (decision.type === "ask") {
      if (!timeLatencyStage("validation", () => groundedChoices(decision.choices, observations), "evidence", Boolean)) return blocked("MISSING_EVIDENCE");
      trace.push({ step, type: "ask",reasonCode:decision.reasonCode,field:decision.field,tool:decision.blockingAction });
      return outcome("awaiting_input", { question: decision.question, choices: decision.choices,clarification:{reasonCode:decision.reasonCode,field:decision.field,blockingAction:decision.blockingAction} });
    }
    if (decision.type === "finish") {
      if (!allowContent && !decision.evidenceIds.length) return blocked("INVALID_DECISION");
      if (allowContent && decision.kind === "content") {
        const missingAccount=contract?.deliverables?.some(d=>d.kind==='account');
        const independentTemplate=decision.templateView&&!decision.artifact&&(!missingAccount||(decision.partial&&decision.question));
        const pendingAction=contract?.deliverables.some(d=>['operation','automation','schedule'].includes(d.kind)&&d.stage!=='preview');
        const isPartial=decision.partial&&decision.question&&(decision.questionKind!=='optional'||missingAccount||pendingAction);
        if(independentTemplate&&continuation?.artifact&&decision.disposition!=='new')return blocked('PATCH_REQUIRED');
        if(missingAccount&&!independentTemplate)return blocked("MISSING_EVIDENCE");
        if (decision.facts?.length || decision.evidenceIds.length) return blocked("INVALID_CONTENT_CLAIMS");
        if(continuation?.artifact?.provenance&&decision.disposition!=='new'&&(continuation.artifact.kind!=='table'||!decision.edits||decision.artifact||decision.appendRows))return blocked('SOURCE_EDIT_REQUIRED');
        let artifact;
        try {
          if(independentTemplate)artifact=createPartialTemplate(decision.templateView);
          else if(continuation?.artifact?.kind === "table" && decision.disposition !== "new") {
            if((!decision.edits && !decision.appendRows) || decision.artifact) return blocked("PATCH_REQUIRED");
            artifact=editArtifact(continuation.artifact,decision.edits,decision.appendRows);
          } else artifact = normalizeArtifact(decision.artifact ? {...decision.artifact,...(decision.artifact.rows&&!decision.artifact.notes&&decision.notes?{notes:decision.notes}:{})} : {kind:"document",title:"回答",body:decision.reply});
        }
        catch(error) { if(error.decisionRepair)throw error;return blocked("INVALID_ARTIFACT"); }
        if(hasUnverifiedClaims(artifact))return blocked("UNVERIFIED_CLAIM");
        safeArtifact=artifact;safeDisposition=decision.disposition??((decision.edits||decision.appendRows)?"edit":"new");
        if (contract?.deliverables?.some(item=>item.kind==='account'||(["operation","automation","schedule"].includes(item.kind)&&item.stage!=='preview')) && !(decision.partial && decision.question))return blocked("MISSING_EVIDENCE");
        trace.push({step,type:"finish",kind:"content",checker:"artifact_structure_and_unverified_claims"});
        return outcome(isPartial ? "awaiting_input" : "completed",{...(isPartial?{question:decision.question,partial:true}:{}),kind:"content",artifact,...(decision.question&&!isPartial?{followUp:decision.question}:{}),disposition:decision.disposition ?? ((decision.edits||decision.appendRows)?"edit":"new"),reply:renderArtifact(artifact),evidenceIds:[]});
      }
      if (!decision.evidenceIds.length || (allowContent && !decision.facts?.length)) return blocked("MISSING_EVIDENCE");
      if (!timeLatencyStage("validation", () => grounded(decision, observations), "evidence", Boolean)) return blocked("MISSING_EVIDENCE");
      const evidenceIds = [...new Set(decision.evidenceIds)];
      let ambiguousSource=false;
      const sourceSpecs=Object.fromEntries((decision.facts??[]).map(fact=>{
        const matches=observations.filter(o=>decision.evidenceIds.includes(o.id)&&o.result.ok&&[].concat(o.result.data??[]).some(record=>record&&Object.entries(fact).every(([key,value])=>Object.hasOwn(record,key)&&isDeepStrictEqual(record[key],value))));
        const expected=decision.disposition!=='new'?continuation?.artifact?.provenance?.sources?.[fact.id]?.capability:undefined;
        const names=new Set(matches.map(o=>o.tool));
        const observation=expected?matches.find(o=>o.tool===expected):names.size===1?matches[0]:undefined;
        if(!expected&&names.size>1)ambiguousSource=true;
        const capability=observation&&registry.get(observation.tool);
        return [fact.id,{capability:capability?.name,title:capability?.outputTitle??'已核实记录',fields:capability?.outputFields??{}}];
      }));
      let artifact,disposition=decision.disposition??(continuation?.artifact?'edit':'new');
      if(allowContent){
        if(ambiguousSource&&(decision.groundedView||decision.factPatches))return blocked('AMBIGUOUS_SOURCE');
        if(decision.artifact)return blocked(continuation?.artifact&&disposition!=='new'?'PATCH_REQUIRED':'GROUNDED_VIEW_REQUIRED');
        if(decision.factBindings||decision.edits||decision.appendRows)return blocked('SOURCE_IDENTITY_REQUIRED');
        if(continuation?.artifact&&disposition!=='new'){
          if(decision.groundedView)return blocked('PATCH_REQUIRED');
          if(decision.factPatches){try{artifact=editGroundedView(continuation.artifact,decision.factPatches,decision.facts,sourceSpecs);}catch{return blocked('INVALID_GROUNDED_EDIT');}}
        }else if(decision.groundedView){try{artifact=createGroundedView(decision.groundedView,decision.facts,sourceSpecs);}catch{return blocked('INVALID_GROUNDED_VIEW');}}
        if(contract?.deliverables?.some(item=>item.kind==='content')&&!artifact)return blocked('MISSING_ARTIFACT');
      }
      const hiddenFields=new Set(['id','userId','owner','version','sourceId']);
      const factsReply=artifact?'':allowContent?decision.facts.map(fact=>Object.entries(fact).filter(([key])=>!hiddenFields.has(key)).map(([key,value])=>`${sourceSpecs[fact.id]?.fields[key]??key}: ${typeof value==='string'?value:JSON.stringify(value)}`).join("；")).filter(Boolean).join("\n")||'已找到对应记录。':decision.reply;
      const details={kind:"grounded",...(artifact?{artifact,disposition}:{}),reply:artifact?renderArtifact(artifact):factsReply,factsReply,facts:decision.facts,evidenceIds};
      trace.push({step,type:"finish",evidenceIds,checker:"grounded_facts_and_artifact"});
      const actionPending=contract?.deliverables?.some(item=>["operation","automation","schedule"].includes(item.kind)&&item.stage!=='preview');
      if(actionPending&&!(decision.partial&&decision.question))return outcome("blocked",{...details,code:"MISSING_OPERATION"});
      return outcome(decision.partial&&decision.question?"awaiting_input":"completed",{...details,...(decision.partial&&decision.question?{partial:true,question:decision.question}:{})});
    }

    const { tool, args } = decision;
    let key;
    try {
      key = callKey(`${decision.type}:${tool}`, args);
    } catch {
      return blocked("INVALID_DECISION");
    }
    if (attempted.has(key)) return blocked("NO_PROGRESS");
    if(decision.type!=="propose")attempted.add(key);

    let result;
    const capability = registry.get(tool);
    if (!capability || (decision.type === "call" ? capability.effect !== "read" : capability.effect !== "write")) {
      result = { ok: false, code: "UNKNOWN_TOOL" };
    } else {
      try {
        if (decision.type === "propose") {
          if(allowContent&&decision.artifact&&continuation?.artifact?.provenance)return blocked("SOURCE_EDIT_REQUIRED");
          if(allowContent&&decision.artifact&&contract?.deliverables?.some(d=>d.kind==='account'))return blocked("INVALID_CONTENT_CLAIMS");
          let actionStage;
          if(allowContent&&context.requireActionContract&&!sawCurrentContract){actionAuthority??=new Map();return blocked('MISSING_ACTION_CONTRACT');}
          if(allowContent&&contract){
            const requested=contract.deliverables.filter(d=>matches(d,capability));
            if(requested.length!==1)return blocked(requested.length?'AMBIGUOUS_ACTION_STAGE':'ACTION_NOT_REQUESTED');
            actionStage=requested[0].stage;
            if(!['preview','execute'].includes(actionStage))return blocked('AMBIGUOUS_ACTION_STAGE');
          }
          if(!decision.evidenceIds.length && (capability.requiresEvidence || !allowContent))return blocked("MISSING_EVIDENCE",{field:'evidenceIds',allowedCorrection:`先call本轮读取能力 ${capability.evidenceFrom?.join(', ')||'与该目标对应的读取能力'}，再引用返回的obs ID；旧提案和历史obs不能作为本轮证据。`});
          const cited = observations.filter((item) => decision.evidenceIds.includes(item.id) && item.result.ok);
          if (cited.length !== new Set(decision.evidenceIds).size) return blocked("MISSING_EVIDENCE");
          const normalized = capability.input.parse(args);
          attempted.add(key);
          const preview = await timeLatencyStage("capability", () => withSignal(() => invokeCapability(capability, normalized, {
            ...context, actorId, evidence: structuredClone(cited.flatMap(({ result }) => result.data)),
          }, { signal: activeSignal, phase: "prepare" }), activeSignal), "prepare");
          trace.push({ step, type: "propose", tool, evidenceIds: decision.evidenceIds });
          let artifact=safeArtifact;
          const artifactDisposition=decision.artifact?"new":safeDisposition;
          if(allowContent && decision.artifact){try{artifact=normalizeArtifact({...decision.artifact,...(decision.artifact.rows&&!decision.artifact.notes&&decision.notes?{notes:decision.notes}:{})});}catch{return blocked("INVALID_ARTIFACT");}}
          if(artifact && hasUnverifiedClaims(artifact))return blocked("UNVERIFIED_CLAIM");
          if(actionStage==='preview'){
            const operationPreview=preview?.preparedArgs?preview.preview:preview;
            trace.push({step,type:'preview',tool,checker:'preview_has_no_executable_action'});
            return outcome('completed',{...(artifact?{artifact,disposition:artifactDisposition}:{}),operationPreview,reply:`${artifact?renderArtifact(artifact)+'\n\n':''}仅预览，未保存或执行：\n${operationPreview?.summary??operationPreview?.markdown??JSON.stringify(operationPreview)}`});
          }
          return outcome("awaiting_confirmation", { ...(artifact?{artifact,disposition:artifactDisposition}:{}),action: { capability: tool, args: preview?.preparedArgs ? capability.input.parse(preview.preparedArgs) : normalized }, preview:preview?.preparedArgs ? preview.preview : preview });
        }
        const value = await timeLatencyStage("capability", () => withSignal(() => {
          toolCalls += 1;
          return invokeCapability(capability, structuredClone(args), { ...context, actorId }, { signal: activeSignal });
        }, activeSignal), "read");
        result = { ok: true, data: JSON.parse(JSON.stringify(value)) };
      } catch (error) {
        if(error.decisionRepair)throw error;
        if (activeSignal.aborted) return cancelled();
        result = { ok: false, code: toolFailure(error) };
      }
    }
    if (activeSignal.aborted) return cancelled();
    const observationId = `obs-${observations.length + 1}`;
    observations.push({ id: observationId, tool, args, result });
    trace.push({ step, type: "call", tool, observationId, ...(result.ok ? {} : { code: result.code }) });
    }catch(error){
      if(!error.decisionRepair)throw error;
      repairs++;feedback={code:error.code,...(error.field?{field:error.field,allowedCorrection:error.allowedCorrection}:{}),...(error.code==='PATCH_REQUIRED'?{field:'artifact',allowedCorrection:'只返回edits或appendRows补丁，删除整表artifact；首个数据行row=0，首列column=0。'}:{}),instruction:'修正当前决策。区分通用建议、仅预览与执行；已有观察可复用。只读事实不能证明执行；不要新增用户未要求的操作。'};
      trace.push({step,type:'repair',code:error.code,checker:checkerFor(error.code)});
      if(step===maxSteps)return outcome('blocked',{code:error.code,...(safeArtifact?{artifact:safeArtifact,partial:true,retryable:true}:{} )});
    }finally{processingDecision=false;}
  }
  return blocked("BUDGET_EXHAUSTED");
}
