import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryStatus } from './deliveryStatus.js';

const now = new Date('2026-12-01T08:00:00Z');
const occurrence = new Date(+now - 60000);
const scope = { userId: 'owner', ruleId: 'rule', ruleVersion: 2 };
const result = { operationId: 'delivery', ruleId: 'rule', ruleVersion: 2, delivery: 'queued' };
const completed = { status: 'completed', occurrence, id: 'event', result };
const entry = { id: 'delivery', deliveredAt: now, cancelledAt: null };
const proof = { eventId: 'event', operationId: 'delivery', ruleId: 'rule', version: 2 };

function inspect(events, delivery, automation, version = 2) {
  const db = {
    assistantRule: { findFirst({ where }) {
      assert.deepEqual(where, { id: 'rule', userId: 'owner' });
      return { enabled: true, nextAt: new Date(+now + 60000), version };
    } },
    assistantEvent: { findMany({ where, orderBy, take }) {
      assert.deepEqual(where, scope);
      assert.equal(take, 2);
      assert.equal(orderBy[0].occurrence, 'desc');
      return events;
    } },
    assistantDelivery: { findFirst({ where, select }) {
      assert.deepEqual(where, { eventId: 'event', userId: 'owner' });
      assert.equal(select.content, undefined);
      return delivery;
    } },
    companionMessage: { findFirst({ where, select }) {
      assert.deepEqual(where, { id: 'automation:delivery', userId: 'owner', role: 'assistant', kind: 'proactive' });
      assert.deepEqual(select, { meta: true });
      return automation && { meta: { automation } };
    } },
  };
  return deliveryStatus(db, 'owner', 'rule', 2, now);
}

test('only the current version can use the next trigger when no event exists', async () => {
  assert.deepEqual(await inspect([]), { status: 'upcoming', occurrence: new Date(+now + 60000) });
  assert.deepEqual(await inspect([], null, null, 3), { status: 'unknown' });
  assert.equal(await inspect([], null, null, 1), null);
});

test('queued and cancelled are distinct from a verified in-app delivery', async () => {
  assert.deepEqual(await inspect([{ ...completed, status: 'pending', result: null }]), { status: 'queued', occurrence });
  assert.deepEqual(await inspect([completed], { ...entry, deliveredAt: null }), { status: 'queued', occurrence });
  assert.deepEqual(await inspect([completed], { ...entry, deliveredAt: null, cancelledAt: now }), { status: 'cancelled', occurrence });
  assert.deepEqual(await inspect([completed], entry, proof), { status: 'delivered', occurrence });
});

test('ambiguous events, missing evidence and inconsistent receipts stay unverified', async () => {
  for (const args of [
    [[completed, completed], entry, proof],
    [[completed]],
    [[completed], { ...entry, cancelledAt: now }, proof],
    [[completed], { ...entry, deliveredAt: new Date(+now + 1) }, proof],
    [[completed], { ...entry, id: 'other' }, proof],
    [[completed], entry],
    ...Object.keys(proof).map(key => [[completed], entry, { ...proof, [key]: 'other' }]),
  ]) assert.deepEqual(await inspect(...args), { status: 'unknown', occurrence });
});
