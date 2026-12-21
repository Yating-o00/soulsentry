import { mkdir, readFile, writeFile, unlink, stat, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const id = z.string().regex(/^(?:F-\d+|D\d{8}-(?:W\d+-)?\d+)$/);
const label = z.string().min(1).max(256);
const text = z.string().max(8000);
const item = z.object({
  id, title: label, short: label, priority: label, domain: label, owner: label,
  day: z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/), wave: z.number().int().positive(),
  rank: z.number().int().nonnegative(), depends: z.array(id).max(100),
  status: label, scenario: text, location: text, change: text, accept: text, deferred: z.boolean()
}).strict();

export const snapshot = z.object({
  version: z.literal(1), updatedAt: z.string().datetime({ offset: true }), items: z.array(item).max(5000)
}).strict().refine(({items})=>{
  const ids = new Set(items.map(row=>row.id));
  return ids.size === items.length && items.every(row=>row.depends.every(parent=>ids.has(parent) && parent!==row.id));
});

function directory(){
  const shared = process.env.SHARED_DIR || path.join(process.env.APP_ROOT || "/opt/soulsentry","shared");
  return process.env.LAB_ROADMAP_DIR || path.join(shared,"lab-roadmap");
}

function viewerPath(userId){
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(userId) || typeof userId !== "string") throw new Error("Invalid user");
  return path.join(directory(),"viewers",userId+".json");
}

// Only the server operator CLI writes this directory. No editable preference or role grants access.
export async function setViewer(userId,enabled){
  const file=viewerPath(userId);
  if(!enabled){
    try { await unlink(file); } catch(error){ if(error.code!=="ENOENT") throw error; }
    return;
  }
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const tmp=file+"."+randomUUID();
  await writeFile(tmp,JSON.stringify({userId}),{flag:"wx",mode:0o600});
  await rename(tmp,file);
}

export async function hasLabRoadmapAccess(user){
  try { return JSON.parse(await readFile(viewerPath(user.id),"utf8")).userId===user.id; }
  catch { return false; }
}

export async function readRoadmap(){
  const file=path.join(directory(),"roadmap.json");
  const info=await stat(file);
  if(!info.isFile() || info.size>8*1024*1024) throw new Error("Invalid snapshot");
  return snapshot.parse(JSON.parse(await readFile(file,"utf8")));
}

export async function installRoadmap(raw){
  if(Buffer.byteLength(raw)>8*1024*1024) throw new Error("Invalid snapshot");
  const data=snapshot.parse(JSON.parse(raw));
  await mkdir(directory(),{recursive:true,mode:0o700});
  const file=path.join(directory(),"roadmap.json");
  const tmp=file+"."+randomUUID();
  await writeFile(tmp,JSON.stringify(data),{flag:"wx",mode:0o600});
  await rename(tmp,file);
}
