import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTaskIcs } from './ics.js';

test('calendar text escapes separators, backslashes, and all newline styles', () => {
  const calendar = buildTaskIcs({
    id: 'task-1',
    title: 'Meet, plan; review\\share\r\nsecond line',
    description: 'one\rtwo\nthree\r\nfour',
    reminder_time: '2026-11-03T10:00:00Z',
  }, new Date('2026-11-01T00:00:00Z'));

  assert.ok(calendar.includes('SUMMARY:Meet\\, plan\\; review\\\\share\\nsecond line\r\n'));
  assert.ok(calendar.includes('DESCRIPTION:one\\ntwo\\nthree\\nfour\r\n'));
  assert.ok(calendar.includes('DTSTART:20261103T100000Z\r\nDTEND:20261103T110000Z\r\n'));
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
});

test('calendar defaults to a reminder one hour after creation', () => {
  const calendar = buildTaskIcs({ id: 'task-2' }, new Date('2026-11-01T00:00:00Z'));
  assert.ok(calendar.includes('DTSTAMP:20261101T000000Z\r\nDTSTART:20261101T010000Z\r\nDTEND:20261101T020000Z\r\n'));
  assert.ok(calendar.includes('SUMMARY:共同约定\r\nDESCRIPTION:\r\n'));
});
