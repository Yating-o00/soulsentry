import {assertRequestLease} from "../assistantReplay.js";
import { timeLatencyStage } from "../conversationLatency.js";

// Keep private continuation data separate from companion chat and memory retrieval.
const json = (value) => JSON.parse(JSON.stringify(value));

export function createTaskWorkflowStore(db, {requestKey,requestLeaseToken} = {}) {
  return {
    create({ id, actorId, data }) {
      return timeLatencyStage("persistence", () => db.harnessTask.create({ data: { id, userId: actorId, data: json(data) } }), "task_create");
    },
    async get(id, actorId,artifactId) {
      if (!id) return null;
      const task=await timeLatencyStage("context", () => db.harnessTask.findFirst({ where: { id, userId: actorId } }), "task_load");
      if(task && artifactId){
        const entry=await db.assistantArtifact.findFirst({where:{id:artifactId,taskId:id,userId:actorId}});
        if(!entry)return null;
        return {...task,data:{...task.data,artifact:entry.data,artifactId:entry.id,artifactVersion:entry.version}};
      }
      return task;
    },
    async replace(task, data) {
      const next = json(data);
      const result = await timeLatencyStage("persistence", () => db.$transaction(async tx => {
        await assertRequestLease(tx,{requestKey,requestLeaseToken});
        const changed = await tx.harnessTask.updateMany({
          where: { id: task.id, userId: task.userId, revision: task.revision },
          data: { data: next, revision: { increment: 1 } },
        });
        if(changed.count && next.artifactId && next.artifact)await tx.assistantArtifact.upsert({where:{id:next.artifactId},create:{id:next.artifactId,userId:task.userId,taskId:task.id,version:next.artifactVersion,data:next.artifact},update:{version:next.artifactVersion,data:next.artifact}});
        if(changed.count && requestKey && next.checkpoint)await tx.assistantRequest.update({where:{id:requestKey},data:{outcome:next.checkpoint}});
        return changed;
      }), "task_update");
      return result.count === 1 ? { ...task, data: next, revision: task.revision + 1 } : null;
    },
  };
}
