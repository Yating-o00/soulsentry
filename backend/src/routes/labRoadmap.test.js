import test, {before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const backend = fileURLToPath(new URL('../../', import.meta.url));
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
let base,db,sign,owner,other,server,access;
const dir=mkdtempSync(join(tmpdir(),'roadmap-'));
const file=join(dir,'roadmap.json');
const data={version:1,updatedAt:'2026-12-21T13:00:00-08:00',items:[
 {id:'F-003',title:'记忆规则',short:'记忆',priority:'P0',domain:'记忆',owner:'A',day:'',wave:1,rank:1,depends:[],status:'进行中',scenario:'场景',location:'记忆入口',change:'处理时限',accept:'到期不再使用',deferred:false}
]};
const get=(user,path='/api/admin/lab-roadmap')=>fetch(base+path,{headers:user?{Authorization:'Bearer '+sign(user)}:{}});
before(async()=>{
 process.env.NODE_ENV='test';
 process.env.DATABASE_URL='file:'+join(dir,'test.db');
 process.env.JWT_SECRET='synthetic-roadmap-jwt-only';
 process.env.LAB_ROADMAP_DIR=dir;
 const sql=execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','diff','--from-empty','--to-schema-datamodel','prisma/schema.prisma','--script'],{cwd:backend,encoding:'utf8'});
 const sqlite=new DatabaseSync(join(dir,'test.db'));sqlite.exec(sql);sqlite.close();
 ({prisma:db}=await import('../lib/prisma.js'));
 ({signAccessToken:sign}=await import('../lib/jwt.js'));
 access=await import('../services/labRoadmap.js');
 const {app}=await import('../app.js');
 owner=await db.user.create({data:{email:'developer@example.invalid'}});
 other=await db.user.create({data:{role:'ADMIN',email:'other@example.invalid'}});
 server=app.listen(0,'127.0.0.1');
 await new Promise((ok,no)=>server.once('listening',ok).once('error',no));
 base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{server?.closeAllConnections();server?.close();await db?.$disconnect();rmSync(dir,{recursive:true,force:true});});
test('only explicitly provisioned IDs, independent of admin and JWT email',async()=>{
 assert.equal((await get()).status,401);
 assert.equal((await get(other)).status,403);
 assert.equal((await get(owner)).status,403);
 await access.setViewer(owner.id,true);
 assert.equal((await get({...other,email:owner.email})).status,403);
 assert.equal((await (await get(owner,'/api/users/me')).json()).lab_roadmap_access,true);
 assert.equal((await (await get(other,'/api/users/me')).json()).lab_roadmap_access,false);
 assert.equal((await get(owner)).status,503);
 writeFileSync(file,JSON.stringify(data));
 const res=await get(owner);
 assert.match(res.headers.get('cache-control'),/no-store/);
 assert.deepEqual(await res.json(),data);
 await access.setViewer(owner.id,false);
 assert.equal((await get(owner)).status,403);
});
test('changes visible without restart, private fields and invalid snapshots rejected',async()=>{
 await access.setViewer(owner.id,true);
 writeFileSync(file,JSON.stringify({...data,items:[]}));
 assert.deepEqual((await (await get(owner)).json()).items,[]);
 for(const raw of ['{',JSON.stringify({...data,events:['secret']}),JSON.stringify({...data,items:[{...data.items[0],note:'secret'}]})]){
  writeFileSync(file,raw);
  const res=await get(owner);
  assert.equal(res.status,503);
  assert.ok(!(await res.text()).includes('secret'));
 }
});
test('operator CLI resolves an existing account and rejects invalid updates without replacing the last good snapshot',async()=>{
 const cli=(op,input)=>execFileSync(process.execPath,['scripts/lab-roadmap.js',op],{cwd:backend,input,stdio:['pipe','pipe','pipe']});
 cli('revoke',owner.email);
 assert.throws(()=>cli('grant','unknown@example.invalid'));
 assert.equal((await get(owner)).status,403);
 assert.throws(()=>cli('grant',owner.email.toUpperCase()));
 cli('grant',owner.email+'\n');
 cli('import',JSON.stringify(data));
 for(const raw of [{...data,notes:[]},{...data,items:[data.items[0],data.items[0]]},{...data,items:[{...data.items[0],depends:['F-002']}]}]){
  assert.throws(()=>cli('import',JSON.stringify(raw)));
 }
 assert.deepEqual(await (await get(owner)).json(),data);
 assert.equal((await get(other)).status,403);
 cli('revoke',owner.email);
 assert.equal((await get(owner)).status,403);
});
test('ambiguous emails never change either membership and verified IDs stay independent', async () => {
  const cli = (op, value, ...args) => execFileSync(process.execPath,
    ['scripts/lab-roadmap.js', op, ...args], {cwd:backend,input: value, stdio: 'pipe'});
  const make = email => db.user.create({data: {email}});
  const first = await make('Member@example.invalid');
  const secondEmail = first.email.toLowerCase();
  cli('import', JSON.stringify(data));
  cli('grant', first.email);
  assert.equal((await get(first)).status, 200);
  cli('revoke', first.email);
  const second = await make(secondEmail);
  const read = async () => [(await get(first)).status, (await get(second)).status];
  assert.deepEqual(await read(), [403, 403]);
  for (const account of [first, second]) {
    assert.throws(() => cli('grant', account.email));
    assert.deepEqual(await read(), [403, 403]);
  }
  assert.throws(() => cli('grant', 'nonexistent-id', '--by-id'));
  assert.throws(() => cli('grant', '../bad', '--by-id'));
  cli('grant', first.id, '--by-id');
  assert.deepEqual(await read(), [200, 403]);
  cli('grant', second.id, '--by-id');
  for (const account of [first, second]) {
    assert.throws(() => cli('revoke', account.email));
    assert.deepEqual(await read(), [200, 200]);
  }
  cli('revoke', first.id, '--by-id');
  assert.deepEqual(await read(), [403, 200]);
  cli('revoke', second.id, '--by-id');
  assert.deepEqual(await read(), [403, 403]);
});
