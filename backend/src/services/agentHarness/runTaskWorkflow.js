import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { invokeCapability } from "./capability.js";
import { runHarnessDecision, withSignal } from "./runReadHarness.js";
import { timeLatencyStage } from "../conversationLatency.js";

const CLAIM_EXPIRY_MS = 15_000;
const REPLAY_WAIT_MS = 1_000;
const WRITE_TIMEOUT_MS = 6_000;

function controlledError(error) {
  const code = String(error?.code ?? "").toLowerCase();
  return ["forbidden", "precondition_changed", "invalid_input"].includes(code) ? code : null;
}

function receiptOutcome(receipt, operationId) {
  return receipt ? { status: "completed", operationId, receipt } : { status: "unverified", operationId };
}

async function verify(capability, args, context) {
  try {
    const signal = AbortSignal.timeout(WRITE_TIMEOUT_MS);
    const receipt = await timeLatencyStage("validation", () => withSignal(
      () => invokeCapability(capability, args, context, { phase: "verify", signal }), signal,
    ), "receipt", (result) => result?.operationId === context.operationId);
    return receipt?.operationId === context.operationId ? receipt : null;
  } catch {
    return null;
  }
}

async function applyAndVerify(capability, args, context) {
  try {
    const signal = AbortSignal.timeout(WRITE_TIMEOUT_MS);
    await timeLatencyStage("capability", () => withSignal(() => invokeCapability(capability, args, context, { signal }), signal), "apply");
  } catch (error) {
    const code = controlledError(error);
    if (code) return { status: "blocked", code };
    // The write may have committed before the caller lost the response.
  }
  return receiptOutcome(await verify(capability, args, context), context.operationId);
}

export function createTaskWorkflow({ store, capabilities, decide, now = Date.now, allowContent = false, context = {} }) {
  async function plan(input, task) {
    const state = task.data;
    const continuation = input.type === "reply" ? {
      request: state.request, replies: state.replies, question: state.question, choices: state.choices,
      lastVerifiedResult:state.lastVerifiedResult,verifiedReceipts:state.verifiedReceipts,proposal: state.proposal?.actions, artifact: state.artifact, artifactVersion: state.artifactVersion, contract:state.contract,
    } : undefined;
    const decision = await runHarnessDecision({
      actorId: input.actorId, taskId: task.id, input: input.text, continuation, capabilities, decide, allowProposal: true, allowContent, context,
    });
    const { action, preview, ...outcome } = decision;
    if(context.diagnostics)outcome.diagnostics=context.diagnostics;
    const proposal = action ? { id: task.id, version: (state.proposalSequence ?? state.proposal?.version ?? 0) + 1, actions: [action], preview } : undefined;
    const artifactId=outcome.artifact ? (outcome.disposition === "new" || !state.artifactId ? randomUUID() : state.artifactId) : state.artifactId;
    const artifactVersion=outcome.artifact ? (outcome.disposition === "new" ? 1 : (state.artifactVersion??0)+1) : state.artifactVersion;
    const artifacts=outcome.artifact ? [...(state.artifacts??[]).filter(item=>item.id!==artifactId),{id:artifactId,version:artifactVersion,title:outcome.artifact.title,kind:outcome.artifact.kind}] : state.artifacts;
    const next = {
      artifactId,artifacts,
      lastVerifiedResult:state.lastVerifiedResult,verifiedReceipts:state.verifiedReceipts,
      request: state.request,
      contract:outcome.contract ?? state.contract,
      replies: input.type === "reply" ? [...(state.replies ?? []), input.text].slice(-8) : [],
      status: outcome.status, question: outcome.question, choices: outcome.choices,
      proposal,
      proposalSequence:proposal?.version ?? state.proposalSequence ?? state.proposal?.version ?? 0,
      artifact: outcome.artifact ?? state.artifact,
      artifactVersion,
    };
    next.checkpoint = { ...outcome,...(context.usageSummary?{usage:structuredClone(context.usageSummary)}:{}),revision:task.revision+1,artifactVersion:next.artifactVersion,artifactId:next.artifactId,artifacts:next.artifacts,...(proposal?{proposal}:{}) };
    const saved = await store.replace(task, next);
    if (!saved) return { taskId: task.id, runId: outcome.runId, status: "blocked", code: "task_changed" };
    return { ...outcome, revision:saved.revision, artifactVersion:next.artifactVersion,artifactId:next.artifactId,artifacts:next.artifacts, ...(proposal ? { proposal } : {}) };
  }

  async function settle(task, result) {
    return store.replace(task, { ...task.data, status: result.status, result,...(result.status==="completed"&&result.receipt?{lastVerifiedResult:result,verifiedReceipts:[...(task.data.verifiedReceipts??[]).filter(item=>item.operationId!==result.operationId),result].slice(-8)}:{}),checkpoint:{taskId:task.id,runId:randomUUID(),revision:task.revision+1,...result,...(context.usageSummary?{usage:structuredClone(context.usageSummary)}:{})} });
  }

  async function confirm(input, task, answer) {
    const expected = task.data.proposal;
    if (!expected || expected.id !== input.proposal?.id || expected.version !== input.proposal.version) {
      return answer({ status: "blocked", code: "stale_proposal" });
    }
    const { capability: name, args } = expected.actions[0];
    const capability = capabilities.find((entry) => entry.name === name && entry.effect === "write" && entry.verify);
    if (!capability) return answer({ status: "blocked", code: "capability_unavailable" });
    const executionContext = { ...context, actorId: input.actorId, operationId: `harness:${expected.id}:${expected.version}` };
    const deadline = performance.now() + REPLAY_WAIT_MS;
    while (task?.data.proposal?.version === expected.version) {
      const state = task.data;
      if (state.result?.status === "completed" || state.result?.status === "blocked") return answer({...state.result,revision:task.revision});
      if (state.result?.status === "unverified" || (state.status === "applying" && now() - state.claimedAt >= CLAIM_EXPIRY_MS)) {
        const result = receiptOutcome(await verify(capability, args, executionContext), executionContext.operationId);
        const saved=await settle(task, result);
        return answer({...result,revision:saved?.revision??task.revision});
      }
      if (state.status === "awaiting_confirmation") {
        const claimed = await store.replace(task, { ...state, status: "applying", claimedAt: now() });
        if (claimed) {
          const result = await applyAndVerify(capability, args, executionContext);
          const saved=await settle(claimed, result);
          return answer({...result,revision:saved?.revision??claimed.revision});
        }
      } else if (state.status === "applying") {
        if (performance.now() >= deadline) return answer({ status: "unverified", operationId: executionContext.operationId });
        await timeLatencyStage("replay_wait", () => delay(20));
      } else {
        return answer({ status: "blocked", code: "stale_proposal" });
      }
      task = await store.get(task.id, input.actorId);
    }
    return answer({ status: "blocked", code: "stale_proposal" });
  }

  return async function run(input) {
    const answer = (result) => ({ taskId: input.taskId, runId: randomUUID(),...(context.diagnostics?{diagnostics:context.diagnostics}:{}), ...result });
    if (!input.actorId) return answer({ status: "blocked", code: "forbidden" });
    if (input.type === "message") {
      let task = input.newTaskId && await store.get(input.newTaskId,input.actorId);
      if(task?.data.checkpoint)return task.data.checkpoint;
      if(task){
        const resumed={...task.data,status:"planning"};delete resumed.checkpoint;
        task=await store.replace(task,resumed);
        if(!task)return answer({status:"blocked",code:"task_changed"});
      }else task = await store.create({ id: input.newTaskId ?? randomUUID(), actorId: input.actorId, data: { request: input.text, status: "planning" } });
      return plan(input, task);
    }
    const task = await store.get(input.taskId, input.actorId,input.artifactId);
    if (!task) return answer({ status: "blocked", code: "forbidden" });
    if (input.type === "confirm") return confirm(input, task, answer);
    if (input.type === "reply" && allowContent && input.expectedRevision !== task.revision && !(context.requestKey && task.data.planningRequestKey === context.requestKey && task.data.sourceRevision === input.expectedRevision)) return answer({status:"blocked",code:"task_changed"});
    if (input.type !== "reply" || task.data.status === "applying" || (task.data.status === "completed" && !allowContent) || task.data.status === "unverified") {
      return answer({ status: "blocked", code: "task_changed" });
    }
    const legacyVerified=task.data.result?.status==='completed'&&task.data.result.receipt?task.data.result:undefined;
    const lastVerifiedResult=task.data.lastVerifiedResult??legacyVerified;
    const verifiedReceipts=task.data.verifiedReceipts??(lastVerifiedResult?[lastVerifiedResult]:[]);
    const reserving={...task.data,lastVerifiedResult,verifiedReceipts,status:"planning",planningRequestKey:context.requestKey,sourceRevision:input.expectedRevision,result:undefined};
    delete reserving.checkpoint;
    const reserved = await store.replace(task,reserving);
    return reserved ? plan(input, reserved) : answer({ status: "blocked", code: "task_changed" });
  };
}
