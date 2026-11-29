import test from 'node:test';
import assert from 'node:assert/strict';
import {hasUnverifiedClaims} from './deliverable.js';
const text=body=>({kind:'document',title:'说明',body});
test('scope guard preserves negative and quoted completion examples',()=>{
 assert.equal(hasUnverifiedClaims(text('尚未成功提交，请手动确认。')),false);
 assert.equal(hasUnverifiedClaims(text('示例话术：“已经购买”，并不表示实际执行。')),false);
 assert.equal(hasUnverifiedClaims(text('订单已提交。')),true);
});
