// Inspect the latest occurrence of the version on the receipt. A completed
// worker run alone does not establish delivery to the in-app inbox.
export async function deliveryStatus(tx, userId, ruleId, ruleVersion, now = new Date()) {
  const rule = await tx.assistantRule.findFirst({
    where: { id: ruleId, userId }, select: { version: true, enabled: true, nextAt: true },
  });
  if (!rule || ruleVersion > rule.version) return null;

  const [event, duplicate] = await tx.assistantEvent.findMany({
    where: { userId, ruleId, ruleVersion },
    orderBy: [{ occurrence: 'desc' }, { id: 'desc' }], take: 2,
    select: { id: true, occurrence: true, status: true, result: true },
  });
  if (!event) {
    if (rule.version === ruleVersion && rule.enabled && rule.nextAt > now) {
      return { status: 'upcoming', occurrence: rule.nextAt };
    }
    return { status: 'unknown' };
  }

  const reply = status => ({ status, occurrence: event.occurrence });
  if (event.occurrence > now || +duplicate?.occurrence === +event.occurrence) return reply('unknown');
  const delivery = await tx.assistantDelivery.findFirst({
    where: { eventId: event.id, userId },
    select: { id: true, cancelledAt: true, deliveredAt: true },
  });
  if (!delivery) {
    if (event.status === 'cancelled') return reply('cancelled');
    if (event.status === 'pending' || event.status === 'processing') return reply('queued');
    return reply('unknown');
  }
  const result = event.result;
  if (event.status !== 'completed' || result?.delivery !== 'queued' || result.ruleId !== ruleId
      || result.ruleVersion !== ruleVersion || result.operationId !== delivery.id) return reply('unknown');
  if (delivery.cancelledAt) {
    return reply(delivery.deliveredAt || delivery.cancelledAt < event.occurrence || delivery.cancelledAt > now
      ? 'unknown' : 'cancelled');
  }
  if (!delivery.deliveredAt) return reply('queued');
  if (delivery.deliveredAt < event.occurrence || delivery.deliveredAt > now) return reply('unknown');

  const message = await tx.companionMessage.findFirst({
    where: { id: 'automation:' + delivery.id, userId, role: 'assistant', kind: 'proactive' },
    select: { meta: true },
  });
  const proof = message?.meta?.automation;
  return reply(proof?.ruleId === ruleId && proof.version === ruleVersion
    && proof.eventId === event.id && proof.operationId === delivery.id ? 'delivered' : 'unknown');
}
