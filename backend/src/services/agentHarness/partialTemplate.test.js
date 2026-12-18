import test from 'node:test';import assert from 'node:assert/strict';import {createPartialTemplate} from './partialTemplate.js';
test('partial templates show suggestions separately and cannot fill or smuggle unknown actual values',()=>{
 const view={columns:[{key:'item',label:'真实记录',role:'example'},{key:'quantity',label:'实际余量',role:'input'},{key:'cycle',label:'周期',role:'suggestion'}],rows:[{example:'示例物品',suggestions:{cycle:'每月'}}]};
 const a=createPartialTemplate(view);assert.deepEqual(a.rows,[['示例物品','','每月']]);assert.equal(a.columns[0],'示例项目');assert.equal(a.columns[1],'待填：实际余量');assert.ok(a.columns[2].startsWith('建议：'));assert.ok(a.title.includes('未读取账户记录'));
 for(const row of [{...view.rows[0],actual:{quantity:'999'}},{...view.rows[0],suggestions:{quantity:'999'}}])assert.throws(()=>createPartialTemplate({...view,rows:[row]}));
});
