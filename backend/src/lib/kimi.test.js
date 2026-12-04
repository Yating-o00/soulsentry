import test from "node:test";
import assert from "node:assert/strict";
import { callKimiChat, invokeKimiWebSearch } from "./kimi.js";

function setup(t) {
  const names = ["KIMI_API_KEY", "MOONSHOT_API_KEY", "KIMI_FALLBACK_API_KEY", "MOONSHOT_FALLBACK_API_KEY", "DEEPSEEK_API_KEY"];
  const old = names.map((name) => [name, process.env[name]]);
  t.after(() => old.forEach(([name, value]) => (value === undefined ? delete process.env[name] : (process.env[name] = value))));
  names.forEach((name) => delete process.env[name]);
  process.env.KIMI_API_KEY = "sk-test";
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "log", () => {});
}

const toolCallResponse = (ref) => new Response(JSON.stringify({
  choices: [{
    message: {
      role: "assistant",
      content: "",
      tool_calls: [{
        id: "call_1",
        type: "function",
        function: { name: "$web_search", arguments: JSON.stringify({ refs: [ref] }) },
      }],
    },
    finish_reason: "tool_calls",
  }],
}));

test("联网检索总结轮次超时时，仍保留第一轮已拿到的来源", async (t) => {
  setup(t);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url, request) => {
    calls += 1;
    if (calls === 1) {
      return toolCallResponse({ title: "中国裁判文书网", url: "https://wenshu.court.gov.cn/example" });
    }
    return new Promise((_resolve, reject) => {
      request.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
    });
  });

  const startedAt = Date.now();
  const search = await invokeKimiWebSearch({
    query: "指导案例105号",
    maxRounds: 2,
    fetchTimeout: 30,
    totalTimeout: 250,
    models: ["kimi-test-fast"],
  });

  assert.ok(Date.now() - startedAt < 1500);
  assert.equal(search.answer, "");
  assert.equal(search.references.length, 1);
  assert.equal(search.references[0].url, "https://wenshu.court.gov.cn/example");
});

test("联网检索达到总时限后返回，不拖住整个功能请求", async (t) => {
  setup(t);
  t.mock.method(globalThis, "fetch", async (_url, request) => new Promise((_resolve, reject) => {
    request.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
  }));

  const startedAt = Date.now();
  const search = await invokeKimiWebSearch({
    query: "案例检索",
    maxRounds: 2,
    fetchTimeout: 1000,
    totalTimeout: 60,
    models: ["kimi-test-fast"],
  });

  assert.ok(Date.now() - startedAt < 1500);
  assert.equal(search.answer, "");
  assert.deepEqual(search.references, []);
});

test("检索答案正文里的具体详情链接也会进入来源", async (t) => {
  setup(t);
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    choices: [{
      message: {
        role: "assistant",
        content: "可查阅[中国裁判文书网案例](https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=abc123)核对原文。",
      },
      finish_reason: "stop",
    }],
  })));

  const search = await invokeKimiWebSearch({ query: "案例检索", maxRounds: 1 });

  assert.ok(search.references.some((ref) => ref.url.includes("docId=abc123")));
  assert.ok(search.references.some((ref) => ref.title.includes("裁判文书网")));
});

test("联网检索优先使用调用方指定的快速模型", async (t) => {
  setup(t);
  let requestedModel = "";
  t.mock.method(globalThis, "fetch", async (_url, request) => {
    requestedModel = JSON.parse(request.body).model;
    return new Response(JSON.stringify({
      choices: [{ message: { role: "assistant", content: "检索结果" }, finish_reason: "stop" }],
    }));
  });

  const search = await invokeKimiWebSearch({
    query: "案例检索",
    maxRounds: 2,
    totalTimeout: 2000,
    models: ["kimi-test-fast", "kimi-test-strong"],
  });

  assert.equal(requestedModel, "kimi-test-fast");
  assert.equal(search.answer, "检索结果");
});

test("preferDeepSeek 的延迟敏感任务直接走 DeepSeek", async (t) => {
  const names = ["KIMI_API_KEY", "DEEPSEEK_API_KEY", "KIMI_BASE_URL", "DEEPSEEK_BASE_URL"];
  const old = names.map((name) => [name, process.env[name]]);
  t.after(() => old.forEach(([name, value]) => (value === undefined ? delete process.env[name] : (process.env[name] = value))));
  names.forEach((name) => delete process.env[name]);
  process.env.KIMI_API_KEY = "test-kimi-key";
  process.env.KIMI_BASE_URL = "https://kimi.test/v1";
  process.env.DEEPSEEK_API_KEY = "test-deepseek-key";
  process.env.DEEPSEEK_BASE_URL = "https://deepseek.test/v1";
  t.mock.method(console, "log", () => {});

  let kimiCalls = 0;
  let deepseekCalls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("kimi.test")) kimiCalls += 1;
    else deepseekCalls += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "{\"ok\":true}" }, finish_reason: "stop" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  const result = await callKimiChat({
    messages: [{ role: "user", content: "校准这句话" }],
    responseJsonSchema: true,
    maxTokens: 700,
    preferDeepSeek: true,
    models: ["kimi-k3"],
  });
  assert.equal(result.endpoint, "deepseek");
  assert.equal(kimiCalls, 0);
  assert.equal(deepseekCalls, 1);
});

test("Kimi 空响应时抬升 token 预算并熔断到 DeepSeek", async (t) => {
  const names = ["KIMI_API_KEY", "MOONSHOT_API_KEY", "DEEPSEEK_API_KEY", "KIMI_BASE_URL", "DEEPSEEK_BASE_URL"];
  const old = names.map((name) => [name, process.env[name]]);
  t.after(() => old.forEach(([name, value]) => (value === undefined ? delete process.env[name] : (process.env[name] = value))));
  names.forEach((name) => delete process.env[name]);
  process.env.KIMI_API_KEY = "test-kimi-key";
  process.env.KIMI_BASE_URL = "https://kimi.test/v1";
  process.env.DEEPSEEK_API_KEY = "test-deepseek-key";
  process.env.DEEPSEEK_BASE_URL = "https://deepseek.test/v1";
  t.mock.method(console, "log", () => {});
  t.mock.method(console, "warn", () => {});

  const calls = { kimi: 0, deepseek: 0, kimiMaxTokens: [] };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body || "{}");
    if (String(url).includes("kimi.test")) {
      calls.kimi += 1;
      calls.kimiMaxTokens.push(body.max_tokens);
      return new Response(JSON.stringify({
        choices: [{ message: { content: "" }, finish_reason: "length" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    calls.deepseek += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "{\"reply\":\"ok\"}" }, finish_reason: "stop" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  const first = await callKimiChat({
    messages: [{ role: "user", content: "你好" }],
    responseJsonSchema: true,
    maxTokens: 700,
    fetchTimeout: 5000,
    models: ["kimi-k3", "kimi-k2.7-code-highspeed", "kimi-k2.6"],
  });
  assert.equal(first.endpoint, "deepseek");
  assert.match(first.content, /ok/);
  assert.equal(calls.kimi, 2, "连续两次 Kimi 空响应后应熔断，不再试第三个模型");
  assert.ok(calls.kimiMaxTokens.every((value) => value >= 4096), "Kimi 请求的 max_tokens 应抬到 4096");

  const second = await callKimiChat({
    messages: [{ role: "user", content: "再来一次" }],
    responseJsonSchema: true,
    maxTokens: 700,
    fetchTimeout: 5000,
    models: ["kimi-k3", "kimi-k2.7-code-highspeed", "kimi-k2.6"],
  });
  assert.equal(second.endpoint, "deepseek");
  assert.equal(calls.kimi, 2, "熔断期间不应再请求 Kimi");
  assert.equal(calls.deepseek, 2);
});
