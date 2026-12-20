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

test("联网检索调用 Kimi 新版 /tools/search 接口并整理答案与来源", async (t) => {
  setup(t);
  process.env.KIMI_BASE_URL = "https://kimi.test/v1";
  let requestedUrl = "";
  let requestBody = null;
  let authHeader = "";
  t.mock.method(globalThis, "fetch", async (url, request) => {
    requestedUrl = String(url);
    requestBody = JSON.parse(request.body);
    authHeader = request.headers.Authorization;
    return new Response(JSON.stringify({
      search_results: [
        {
          title: "2024 年中国高校数字化发展报告",
          url: "https://itc.huat.edu.cn/report.pdf",
          snippet: "人工智能赋能高校教学，比例从 52.5% 提升到 72.0%。",
          site_name: "huat.edu.cn",
          date: "2024",
        },
        {
          title: "重复来源",
          url: "https://itc.huat.edu.cn/report.pdf",
          snippet: "重复链接会被去重",
        },
        {
          title: "没有链接的来源",
          url: "javascript:alert(1)",
          snippet: "不应进入来源列表",
        },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  const search = await invokeKimiWebSearch({ query: "高校人工智能教学", limit: 5 });

  assert.equal(requestedUrl, "https://kimi.test/v1/tools/search");
  assert.equal(requestBody.text_query, "高校人工智能教学");
  assert.equal(requestBody.limit, 5);
  assert.equal(authHeader, "Bearer sk-test");
  assert.match(search.answer, /2024 年中国高校数字化发展报告/);
  assert.match(search.answer, /52\.5%/);
  assert.equal(search.references.length, 1);
  assert.equal(search.references[0].url, "https://itc.huat.edu.cn/report.pdf");
});

test("联网检索达到总时限后返回空结果，不拖住整个功能请求", async (t) => {
  setup(t);
  t.mock.method(globalThis, "fetch", async (_url, request) => new Promise((_resolve, reject) => {
    request.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
  }));

  const startedAt = Date.now();
  const search = await invokeKimiWebSearch({
    query: "案例检索",
    totalTimeout: 60,
  });

  assert.ok(Date.now() - startedAt < 1500);
  assert.equal(search.answer, "");
  assert.deepEqual(search.references, []);
});

test("联网检索在主端点认证失败时尝试备用端点", async (t) => {
  setup(t);
  process.env.KIMI_BASE_URL = "https://primary.test/v1";
  process.env.KIMI_FALLBACK_API_KEY = "sk-fallback";
  process.env.KIMI_FALLBACK_BASE_URL = "https://fallback.test/v1";
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(String(url));
    if (String(url).includes("primary.test")) {
      return new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401 });
    }
    return new Response(JSON.stringify({
      search_results: [{ title: "备用来源", url: "https://example.org/report", snippet: "备用端点检索成功" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  const search = await invokeKimiWebSearch({ query: "案例检索" });
  assert.deepEqual(urls, ["https://primary.test/v1/tools/search", "https://fallback.test/v1/tools/search"]);
  assert.equal(search.references[0].url, "https://example.org/report");
  assert.match(search.answer, /备用端点检索成功/);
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
