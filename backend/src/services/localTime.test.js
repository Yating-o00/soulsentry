import test from 'node:test';
import assert from 'node:assert/strict';
import {wallTime,localDate,localClock} from './localTime.js';
test('schedule clocks reject DST gaps and select the first repeated minute',()=>{
 assert.ok(Number.isNaN(wallTime('2026-03-08','02:30','America/Los_Angeles')));
 assert.equal(new Date(wallTime('2026-11-01','01:30','America/Los_Angeles')).toISOString(),'2026-11-01T08:30:00.000Z');
 assert.equal(localDate('2026-11-16T00:00:00Z','America/Los_Angeles'),'2026-11-15');
 assert.equal(localClock('2026-11-16T18:00:00Z','America/Los_Angeles'),'10:00');
});
test('calendar boundaries accept midnight DST jumps while exact missing clock slots remain invalid',async()=>{
 const {loadPlanningBusy,validateScheduledSessions}=await import('./taskHarness.js');
 assert.ok(Number.isNaN(wallTime('2026-09-06','00:00','America/Santiago')));
 const db={task:{findMany:async({where})=>{assert.ok(Number.isFinite(+where.reminderTime.lt));assert.ok(Number.isFinite(+where.endTime.gt));return [];}}};
 for(const startDate of ['2026-08-30','2026-09-06'])await loadPlanningBusy(db,'user',{startDate,horizonDays:7,timezone:'America/Santiago'});
 assert.deepEqual(validateScheduledSessions({children:[{date:'2026-09-06',start_time:'09:00',end_time:'09:20',duration_minutes:20}]},{startDate:'2026-09-06',horizonDays:7,timezone:'America/Santiago',checkWindows:true}),[]);
});
