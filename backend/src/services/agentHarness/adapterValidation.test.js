import test from 'node:test';
import assert from 'node:assert/strict';
import {createCapabilities} from './createCapabilities.js';
import {recordCapabilities} from './recordCapabilities.js';
test('record adapters reject ignored fields and empty operations before any writes',()=>{
 const create=createCapabilities({})[0],update=recordCapabilities({})[1];
 for(const changes of [{},{delete:false},{reminderAt:'2026-11-16T10:00:00Z'},{priority:'high'},{delete:true,title:'混合删除'}])assert.equal(update.input.safeParse({kind:'note',id:'a',version:'b',changes}).success,false);
 assert.equal(create.input.safeParse({kind:'note',title:'资料',reminderAt:'2026-11-16T10:00:00Z'}).success,false);
 assert.equal(update.input.safeParse({kind:'task',id:'a',version:'b',changes:{priority:'high'}}).success,true);
});
