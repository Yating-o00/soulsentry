import test from 'node:test';
import assert from 'node:assert/strict';
import {nextOccurrence} from './schedule.js';
test('daily times use user timezone and skip the spring gap',()=>{
 const s={timezone:'America/Los_Angeles',cadence:'daily',time:'02:30'};
 assert.equal(nextOccurrence(s,new Date('2026-03-08T08:00:00Z')).toISOString(),'2026-03-09T09:30:00.000Z');
});
test('fall repetition fires first local occurrence only',()=>{
 const s={timezone:'America/Los_Angeles',cadence:'daily',time:'01:30'};
 assert.equal(nextOccurrence(s,new Date('2026-11-01T07:00:00Z')).toISOString(),'2026-11-01T08:30:00.000Z');
 assert.equal(nextOccurrence(s,new Date('2026-11-01T08:30:00Z')).toISOString(),'2026-11-02T09:30:00.000Z');
});
test('monthly day 31 skips short months; weekly matches actual weekday',()=>{
 assert.equal(nextOccurrence({timezone:'UTC',cadence:'monthly',time:'10:00',day:31},new Date('2026-02-01')).toISOString(),'2026-03-31T10:00:00.000Z');
 assert.equal(nextOccurrence({timezone:'UTC',cadence:'weekly',time:'10:00',weekday:1},new Date('2026-11-17')).toISOString(),'2026-11-23T10:00:00.000Z');
 assert.throws(()=>nextOccurrence({timezone:'fake',cadence:'daily',time:'10:00'},new Date()));
});
