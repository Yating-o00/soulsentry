import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const backend=fileURLToPath(new URL('../../',import.meta.url));
const prisma=join(backend,'node_modules/prisma/build/index.js');
const baseline=join(backend,'scripts/assistant-eval/fixtures/baseline-schema.prisma');
const current=join(backend,'prisma/schema.prisma');
const diff=args=>execFileSync(process.execPath,[prisma,'migrate','diff',...args,'--script'],{cwd:backend,encoding:'utf8'});
test('additive schema migration preserves old accounts, tasks, notes and pending proposals',()=>{
 const dir=mkdtempSync(join(tmpdir(),'assistant-migration-')),db=new DatabaseSync(join(dir,'old.db'));
 try{
  db.exec(diff(['--from-empty','--to-schema-datamodel',baseline]));
  db.prepare('INSERT INTO User (id,updatedAt) VALUES (?,?)').run('owner','2026-11-16T00:00:00Z');
  db.prepare('INSERT INTO Task (id,userId,title,updatedAt) VALUES (?,?,?,?)').run('task','owner','旧约定','2026-11-16T00:00:00Z');
  db.prepare('INSERT INTO Note (id,userId,content,updatedAt) VALUES (?,?,?,?)').run('note','owner','旧心签','2026-11-16T00:00:00Z');
  const data=JSON.stringify({status:'awaiting_confirmation',proposal:{id:'old',version:2,actions:[]}});
  db.prepare('INSERT INTO HarnessTask (id,userId,data,updatedAt) VALUES (?,?,?,?)').run('pending','owner',data,'2026-11-16T00:00:00Z');
  db.exec(diff(['--from-schema-datamodel',baseline,'--to-schema-datamodel',current]));
  assert.equal(db.prepare('SELECT title FROM Task WHERE id=?').get('task').title,'旧约定');
  assert.equal(db.prepare('SELECT content FROM Note WHERE id=?').get('note').content,'旧心签');
  assert.equal(db.prepare('SELECT data FROM HarnessTask WHERE id=?').get('pending').data,data);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM User').get().n,1);
  for(const table of ['AssistantRequest','AssistantRule','AssistantEvent','AssistantDelivery','AssistantOperation','AssistantInventory','AssistantArtifact'])assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n,0);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
