import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTrials} from './live-summary.js';
test('live metrics preserve category failures, all-repeat failures and unknown usage',()=>{
 const trials=[{case:'a',category:'content',elapsedMs:10,actualAttempts:[{},{}],usage:{logicalCalls:2,totalTokens:30},counts:{chargedCredits:2},grade:{pass:true}},{case:'a',category:'content',elapsedMs:50,actualAttempts:[{}],usage:null,grade:{pass:false}},{case:'b',category:'source',elapsedMs:20,actualAttempts:[{}],usage:{logicalCalls:1,totalTokens:10,missingUsage:true},grade:{pass:false}}];
 const report=summarizeTrials(trials);
 assert.equal(report.casesWithAllRepeatsPassing,0);assert.equal(report.categories.source.gate,false);
 assert.equal(report.metrics.content.p50Ms,10);assert.equal(report.metrics.content.p95Ms,50);
 assert.equal(report.metrics.content.missingUsage,1);assert.equal(report.metrics.content.attempts,3);assert.equal(report.metrics.content.chargedCredits,2);
 assert.equal(report.metrics.source.missingUsage,1);
});
