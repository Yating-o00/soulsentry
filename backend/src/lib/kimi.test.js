import test from "node:test";
import assert from "node:assert/strict";
import { invokeKimiWebSearch } from "./kimi.js";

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
