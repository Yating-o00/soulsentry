// Shared task permissions for legacy and capability paths. Membership is rooted
// in the collaborative task; descendants follow the existing four-level limit.
export async function canTouchTask(db,task,userId) {
 if(!task||task.deletedAt)return false;
 if(task.userId===userId)return true;
 let cursor=task;
 for(let depth=0;depth<4&&cursor?.parentTaskId;depth++){
  cursor=await db.task.findUnique({where:{id:cursor.parentTaskId}});
  if(!cursor||cursor.deletedAt)return false;
  if(cursor.userId===userId)return true;
 }
 if(cursor?.parentTaskId)return false;
 return !!await db.taskMember.findUnique({where:{taskId_userId:{taskId:cursor.id,userId}}});
}
export async function accessibleTaskIds(db,userId){
 const own=await db.task.findMany({where:{userId,deletedAt:null},select:{id:true}});
 const memberships=await db.taskMember.findMany({where:{userId},select:{taskId:true}});
 const roots=await db.task.findMany({where:{id:{in:memberships.map(m=>m.taskId)},deletedAt:null,parentTaskId:null},select:{id:true}});
 let frontier=[...own,...roots].map(t=>t.id);const ids=new Set(frontier);
 for(let depth=0;depth<4&&frontier.length;depth++){
  const children=await db.task.findMany({where:{parentTaskId:{in:frontier},deletedAt:null},select:{id:true}});
  frontier=children.map(t=>t.id).filter(id=>!ids.has(id));frontier.forEach(id=>ids.add(id));
 }
 return [...ids];
}
export async function syncTaskParentProgress(db,parentId){
 if(!parentId)return;
 const children=await db.task.findMany({where:{parentTaskId:parentId,deletedAt:null},select:{status:true}});
 if(children.length)await db.task.update({where:{id:parentId},data:{progress:Math.round(100*children.filter(c=>c.status==='DONE').length/children.length)}});
}
