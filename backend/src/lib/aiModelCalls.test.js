import test from "node:test";
import assert from "node:assert/strict";
import { runAiTaskContext, aiTrace } from "./aiContext.js";
import { callKimiChat } from "./kimi.js";
import { invokeDashboardAi } from "./dashboardAi.js";

function setup(t) {
  const keys = ["KIMI_API_KEY", "MOONSHOT_API_KEY", "KIMI_FALLBACK_API_KEY", "MOONSHOT_FALLBACK_API_KEY", "DEEPSEEK_API_KEY", "CHAT_AI_PROVIDER", "DEEPSEEK_MODELS"];
  const previous = keys.map(key => [key, process.env[key]]);
  t.after(() => previous.forEach(([key, value]) => value === undefined ? delete process.env[key] : process.env[key] = value));
  keys.forEach(key => delete process.env[key]);
  process.env.KIMI_API_KEY = "fake-key";
  process.env.DEEPSEEK_API_KEY = "fake-ds-key";
  const events = [];
  t.mock.method(console, "info", (tag, line) => events.push({ tag, ...JSON.parse(line) }));
  t.mock.method(console, "log", () => {});
  return events;
}
const good = () => new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"ok"}' } }] }));

test("Dashboard delegates to one Kimi logical call; provider fallback retains its ID", async t => {
  const events = setup(t);
  t.mock.method(globalThis, "fetch", async url => url.includes("deepseek") ? good()
    : new Response('{"error":{"code":"insufficient_balance"}}', { status: 429 }));
  await runAiTaskContext("test.call", async () => {
    const result = await invokeDashboardAi({ prompt: "test", responseJsonSchema: true, models: ["kimi-test"], singleAttempt: true, withUsage: true });
    const trace = aiTrace("ai");
    assert.equal(result.callId, trace.callId);
    assert.equal(trace.provider, "deepseek");
    assert.equal(trace.attempts.length, 2);
    assert.equal(new Set(trace.attempts.map(a => a.callId)).size, 1);
    assert.ok(trace.callId);
  });
  const attempts = events.filter(e => e.tag === "[aiAttempt]");
  assert.equal(attempts.length, 4);
  assert.equal(new Set(attempts.map(e => e.callId)).size, 1);
  assert.equal(new Set(attempts.map(e => e.attemptId)).size, 2);
});

test("sequential Kimi and explicitly selected DeepSeek child calls do not share an ID", async t => {
  const events = setup(t);
  t.mock.method(globalThis, "fetch", async () => good());
  await runAiTaskContext("test.calls", async () => {
    const kimi = await callKimiChat({ messages: [{ role: "user", content: "test" }], models: ["kimi-test"] });
    const deepseek = await invokeDashboardAi({ prompt: "test" }, { provider: "deepseek" });
    assert.ok(kimi.callId);
    assert.ok(deepseek.callId);
    assert.notEqual(kimi.callId, deepseek.callId);
  });
  assert.equal(new Set(events.filter(e => e.tag === "[aiAttempt]").map(e => e.requestId)).size, 1);
  assert.equal(new Set(events.filter(e => e.tag === "[aiAttempt]").map(e => e.callId)).size, 2);
});

test("parallel logical calls isolate fallback IDs inside one request", async t => {
  const events = setup(t);
  t.mock.method(globalThis, "fetch", async url => url.includes("deepseek") ? good()
    : new Response('{"error":{"code":"rate_limit_reached"}}', { status: 429 }));
  await runAiTaskContext("test.parallel", () => Promise.all([1, 2].map(() => callKimiChat({ messages: [{ role: "user", content: "test" }], models: ["kimi-test"], singleAttempt: true }))));
  const completed = events.filter(e => e.tag === "[aiAttempt]" && e.event === "completed");
  const calls = new Map();
  for (const e of completed) calls.set(e.callId, [...(calls.get(e.callId) || []), e.provider]);
  assert.equal(calls.size, 2);
  assert.ok([...calls.values()].every(providers => providers.join(",") === "kimi,deepseek"));
});
