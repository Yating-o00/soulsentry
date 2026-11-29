import test from 'node:test';
import assert from 'node:assert/strict';
import {wallTime,localDate,localClock} from './localTime.js';
test('schedule clocks reject DST gaps and select the first repeated minute',()=>{
 assert.ok(Number.isNaN(wallTime('2026-03-08','02:30','America/Los_Angeles')));
 assert.equal(new Date(wallTime('2026-11-01','01:30','America/Los_Angeles')).toISOString(),'2026-11-01T08:30:00.000Z');
 assert.equal(localDate('2026-11-16T00:00:00Z','America/Los_Angeles'),'2026-11-15');
 assert.equal(localClock('2026-11-16T18:00:00Z','America/Los_Angeles'),'10:00');
});
