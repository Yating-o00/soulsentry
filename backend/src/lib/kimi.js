import {reserveModelAttempt} from './modelBudget.js';
import { activateAiContext, classifyAiError, getAiContext, recordAiAttempt, runAiModelCall, runAiTaskContext, upstreamErrorDetails } from "./aiContext.js";
import { withChinaTimeContext } from "./chinaTime.js";

const DEFAULT_BASE_URL = "https://api.moonshot.cn/v1";
const DEFAULT_FALLBACK_BASE_URL = "https://api.moonshot.ai/v1";
// 模型链说明：K2.7 只有编程版（code/code-highspeed），无通用对话版，且 K2 全系 2026-12 底下线；
// 故主用 K3 旗舰，K2.7 编程版与 K2.6 作兜底（账号无权限/下线时自动降级，不影响功能）；
// DeepSeek 作为最后一道兜底：Kimi 全部不可用（欠费/故障/下线）时接管文本对话
const DEFAULT_TEXT_MODELS = ["kimi-k3", "kimi-k2.7-code-highspeed", "kimi-k2.6"];
const DEFAULT_WEB_MODELS = ["kimi-k3", "kimi-k2.7-code-highspeed", "kimi-k2.6"];
// 交互式对话（小助手/搭子）优先走更快的模型，失败再降级到旗舰 K3；
// 复杂任务（解题/周报）仍走 DEFAULT_TEXT_MODELS；行程/灵感走 STRUCTURED_TEXT_MODELS。
export const FAST_TEXT_MODELS = String(process.env.FAST_TEXT_MODELS || "kimi-k2.7-code-highspeed,kimi-k3")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
// 结构化生成（行程/灵感）：K2.7 code-highspeed 出 JSON 通常 6-8 秒；
// 它的推理 token 会占输出预算，调用方需给到 6000 max_tokens。超时/失败再由 DeepSeek 兜底。
export const STRUCTURED_TEXT_MODELS = String(process.env.STRUCTURED_TEXT_MODELS || "kimi-k2.7-code-highspeed")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
// 智能功能的 JSON 结果：先走 K2.7 code-highspeed（结构化输出实测 6-12 秒），
// 失败再切 K3。功能结果动辄几千字，若直接上 K3 常要 20-40 秒，
// 反而更容易在超时前拿不到完整 JSON，最后退化成兜底结果。
export const FEATURE_TEXT_MODELS = String(process.env.FEATURE_TEXT_MODELS || "kimi-k2.7-code-highspeed,kimi-k3")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
// 今日页小助手对话：优先 Kimi K2.7 code-highspeed（实测 1-3 秒返回），
// 再由 callKimiChat 自动切 DeepSeek 兜底。K3 虽然质量更稳，但对话首包常要 15-30 秒，
// 首页连续问答体感太慢；规划器仍单独使用 K3 保证复杂计划质量。
export const DASHBOARD_TEXT_MODELS = String(process.env.DASHBOARD_TEXT_MODELS || "kimi-k2.7-code-highspeed")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com/v1";
// Kimi K3 / K2.7 / K2.6 都是推理模型，reasoning_tokens 也计入 max_tokens。
// 实测 1500/2500 预算下模型会 finish_reason=length 且 content 为空（账号本身正常）。
// 给 Kimi 一个最小输出预算；调用方仍可以传更大的值。
const KIMI_MIN_MAX_TOKENS = Math.max(1024, Number(process.env.KIMI_MIN_MAX_TOKENS) || 4096);
// 连续失败后会短暂熔断 Kimi，文本请求直接走 DeepSeek，避免每次都等 3 个 Kimi 模型超时。
const KIMI_FAILURE_THRESHOLD = Math.max(1, Number(process.env.KIMI_FAILURE_THRESHOLD) || 2);
const KIMI_COOLDOWN_MS = Math.max(60_000, (Number(process.env.KIMI_COOLDOWN_MINUTES) || 10) * 60_000);
let kimiTextFailureStreak = 0;
let kimiTextCooldownUntil = 0;
let kimiVisionFailureStreak = 0;
let kimiVisionCooldownUntil = 0;

function noteKimiFailure(reason, vision = false) {
  if (vision) {
    kimiVisionFailureStreak += 1;
    if (kimiVisionFailureStreak >= KIMI_FAILURE_THRESHOLD) {
      kimiVisionCooldownUntil = Date.now() + KIMI_COOLDOWN_MS;
      console.warn(`[callKimiChat] Kimi 视觉连续失败 ${kimiVisionFailureStreak} 次（${reason}），${Math.round(KIMI_COOLDOWN_MS / 60_000)} 分钟内图片识别直接走 OCR`);
    }
    return;
  }
  kimiTextFailureStreak += 1;
  if (kimiTextFailureStreak >= KIMI_FAILURE_THRESHOLD) {
    kimiTextCooldownUntil = Date.now() + KIMI_COOLDOWN_MS;
    console.warn(`[callKimiChat] Kimi 连续失败 ${kimiTextFailureStreak} 次（${reason}），${Math.round(KIMI_COOLDOWN_MS / 60_000)} 分钟内文本请求直接走 DeepSeek`);
  }
}

function noteKimiSuccess(vision = false) {
  if (vision) {
    kimiVisionFailureStreak = 0;
    kimiVisionCooldownUntil = 0;
    return;
  }
  kimiTextFailureStreak = 0;
  kimiTextCooldownUntil = 0;
}

// Test fixtures simulate independent processes. Never reset the circuit between real requests.
export function resetKimiCooldownForTests() {
  if (!process.env.NODE_TEST_CONTEXT) throw new Error("Only available in node:test");
  noteKimiSuccess();
  noteKimiSuccess(true);
}

function isKimiCoolingDown(vision = false) {
  return Date.now() < (vision ? kimiVisionCooldownUntil : kimiTextCooldownUntil);
}

function canSkipKimiForFallback(hasImage, tools) {
  return !hasImage && !(Array.isArray(tools) && tools.length > 0);
}

function getEndpointConfigs(allowDeepSeekFallback) {
  const primaryApiKey = process.env.KIMI_API_KEY || process.env.MOONSHOT_API_KEY;
  const primaryBaseUrl = (process.env.KIMI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const fallbackApiKey = process.env.KIMI_FALLBACK_API_KEY || process.env.MOONSHOT_FALLBACK_API_KEY;
  const fallbackBaseUrl = (process.env.KIMI_FALLBACK_BASE_URL || DEFAULT_FALLBACK_BASE_URL).replace(/\/+$/, "");

  const endpoints = [];

  if (primaryApiKey) {
    endpoints.push({
      label: "primary",
      apiKey: primaryApiKey.trim(),
      baseUrl: primaryBaseUrl
    });
  }

  if (fallbackApiKey) {
    const normalizedFallbackKey = fallbackApiKey.trim();
    const isDuplicate = endpoints.some((item) => item.apiKey === normalizedFallbackKey && item.baseUrl === fallbackBaseUrl);
    if (!isDuplicate) {
      endpoints.push({
        label: "fallback",
        apiKey: normalizedFallbackKey,
        baseUrl: fallbackBaseUrl
      });
    }
  }

  // DeepSeek 兜底端点：排在最后，Kimi 各端点/模型全部失败后才启用；
  // models 固定在 DeepSeek 自有模型上，不会拿 Kimi 模型名去请求
  const deepseekApiKey = process.env.DEEPSEEK_API_KEY;
  if (allowDeepSeekFallback && deepseekApiKey) {
    const deepseekModels = String(process.env.DEEPSEEK_MODELS || "deepseek-chat")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
    endpoints.push({
      label: "deepseek",
      apiKey: deepseekApiKey.trim(),
      baseUrl: (process.env.DEEPSEEK_BASE_URL || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ""),
      models: deepseekModels.length > 0 ? deepseekModels : ["deepseek-chat"]
    });
  }

  if (endpoints.length === 0) {
    const error = new Error(allowDeepSeekFallback
      ? "KIMI_API_KEY / MOONSHOT_API_KEY / DEEPSEEK_API_KEY 均未配置"
      : "Kimi 未配置 API Key");
    error.status = 500;
    throw error;
  }

  return endpoints;
}

function shouldTryFallback(status, errorText = "") {
  // 401/403 对同一 Kimi 账号重试无用，但换到独立配置的 DeepSeek 端点仍可继续对话；
  // 不能直接判死整条模型链，否则 Kimi Key 失效时今日对话会退化成固定兜底话术
  if ([401, 403].includes(status)) {
    return true;
  }
  // 402 欠费/余额不足：换下一个模型/端点（如 DeepSeek 兜底）继续尝试
  if ([400, 402, 404, 408, 409, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  return /resource_not_found|model_not_found|invalid model|unsupported model|rate limit|overload|timeout|aborted|insufficient/i.test(errorText);
}

function normalizeTemperature(model, temperature) {
  // Kimi K2/K3 系列模型目前只接受 temperature = 1
  if (String(model || "").startsWith("kimi-k")) {
    return 1;
  }
  return temperature;
}

function normalizeJsonString(content) {
  const raw = String(content || "").trim();
  if (!raw) return raw;

  const direct = raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  return direct;
}

export function parseModelJson(content) {
  const normalized = normalizeJsonString(content);

  try {
    return JSON.parse(normalized);
  } catch (_error) {
    const start = normalized.indexOf("{");
    const end = normalized.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(normalized.slice(start, end + 1));
    }
    throw new Error("Kimi 返回内容不是合法 JSON");
  }
}

export async function callKimiChat(options) {
  return runAiTaskContext("model.chat", () => runAiModelCall(() => callKimiChatInContext(options)));
}

async function callKimiChatInContext({
  messages,
  responseJsonSchema,
  model,
  models,
  temperature = 0.3,
  maxTokens = 4000,
  tools,
  fetchTimeout = 30000,
  endpointFetchTimeouts = null,
  signal,
  singleAttempt = false,
  allowDeepSeekFallback = true,
  preferDeepSeek = false
}) {
  activateAiContext();
  // 所有模型调用都带同一份北京时间上下文，生成计划/日期/提醒等不再错位。
  const chatMessages = withChinaTimeContext(messages);
  let endpoints = getEndpointConfigs(allowDeepSeekFallback);
  const hasImage = chatMessages?.some((m) => Array.isArray(m.content) && m.content.some((part) => part.type === "image_url"));
  if (getAiContext()?.provider === "deepseek" && allowDeepSeekFallback && !tools?.length && !hasImage) {
    endpoints = endpoints.filter((endpoint) => endpoint.label === "deepseek");
    if (!endpoints.length) throw new Error("DEEPSEEK_API_KEY is not configured");
  }
  if (hasImage || tools?.length) endpoints = endpoints.filter((endpoint) => endpoint.label !== "deepseek");

  // Kimi 熔断期间：文本请求直接使用 DeepSeek，避免固定等 3 个 Kimi 模型各超时一次。
  // 图片/联网工具请求无法交给 DeepSeek，仍保留 Kimi 尝试。
  if (hasImage && isKimiCoolingDown(true)) {
    const error = new Error("Kimi 视觉识别冷却中，跳过图片模型");
    error.code = "KIMI_VISION_COOLDOWN";
    error.status = 503;
    throw error;
  }
  const textFallbackAvailable = canSkipKimiForFallback(hasImage, tools)
    && endpoints.some((endpoint) => endpoint.label === "deepseek");
  if (textFallbackAvailable && isKimiCoolingDown()) {
    console.log(`[callKimiChat] Kimi 冷却中，直接使用 DeepSeek（剩余 ${Math.ceil((kimiTextCooldownUntil - Date.now()) / 1000)}s）`);
    endpoints = endpoints.filter((endpoint) => endpoint.label === "deepseek");
  }

  // 语音校准等延迟敏感的小任务可以直接走 DeepSeek，省掉 Kimi 推理模型的等待。
  if (preferDeepSeek && canSkipKimiForFallback(hasImage, tools)) {
    const deepseekOnly = endpoints.filter((endpoint) => endpoint.label === "deepseek");
    if (deepseekOnly.length > 0) {
      console.log("[callKimiChat] preferDeepSeek=true，直接使用 DeepSeek");
      endpoints = deepseekOnly;
    }
  }

  const candidateModels = Array.isArray(models) && models.length > 0
    ? models
    : model
      ? [model]
      : (Array.isArray(tools) && tools.length > 0 ? DEFAULT_WEB_MODELS : DEFAULT_TEXT_MODELS);

  let lastStatus = 0;
  let lastErrorText = "";
  let lastError = null;

  console.log(`[callKimiChat] start: models=${candidateModels.join(",")}, endpoints=${endpoints.map((e) => e.label).join(",")}, timeout=${fetchTimeout}ms, msgCount=${chatMessages?.length || 0}`);

  // singleAttempt 只限制每个端点只试一个模型（控制计划类请求的延迟），
  // 不能把后续端点一起砍掉——Kimi 欠费/故障时仍必须轮到 DeepSeek 兜底。
  for (const endpoint of endpoints) {
    // Kimi 在本次请求中途熔断时，不再继续试剩下的 Kimi 模型，直接轮到 DeepSeek。
    if (
      endpoint.label !== "deepseek"
      && canSkipKimiForFallback(hasImage, tools)
      && isKimiCoolingDown(hasImage)
      && endpoints.some((item) => item.label === "deepseek")
    ) {
      console.log("[callKimiChat] Kimi 冷却中，跳过剩余 Kimi 模型");
      continue;
    }
    // DeepSeek 等兜底端点自带模型列表，不沿用 Kimi 候选模型
    const modelsForEndpoint = Array.isArray(endpoint.models) && endpoint.models.length > 0 ? endpoint.models : candidateModels;
    const modelsToTry = singleAttempt ? modelsForEndpoint.slice(0, 1) : modelsForEndpoint;

    for (const candidateModel of modelsToTry) {
      signal?.throwIfAborted();
      if (
        endpoint.label !== "deepseek"
        && canSkipKimiForFallback(hasImage, tools)
        && isKimiCoolingDown(hasImage)
        && endpoints.some((item) => item.label === "deepseek")
      ) {
        console.log("[callKimiChat] Kimi 刚触发冷却，停止本轮剩余 Kimi 模型");
        break;
      }
      // Kimi 推理 token 也占输出预算；低于下限时极易返回 finish_reason=length 的空内容。
      const isKimiModel = /^kimi-/i.test(String(candidateModel || ""));
      const effectiveMaxTokens = endpoint.label !== "deepseek" && isKimiModel
        ? Math.max(maxTokens, KIMI_MIN_MAX_TOKENS)
        : maxTokens;
      const body = {
        model: candidateModel,
        messages: chatMessages,
        temperature: normalizeTemperature(candidateModel, temperature),
        max_tokens: effectiveMaxTokens
      };

      if (responseJsonSchema) {
        body.response_format = { type: "json_object" };
      }

      // DeepSeek 不支持 Kimi 的内置联网工具（builtin_function）：兜底时退化为无工具回答
      if (endpoint.label !== "deepseek" && Array.isArray(tools) && tools.length > 0) {
        body.tools = tools;
      }

      let response;
      let timeoutId;
      const startAt = performance.now();
      // 结构化长 JSON 需要给 DeepSeek 更长的生成时间；Kimi 仍用短窗口先试，
      // 避免 Kimi 想太久把整次请求拖到 20 秒以上。
      const attemptTimeout = reserveModelAttempt(Number(endpointFetchTimeouts?.[endpoint.label]) || fetchTimeout,signal);
      const attempt = {
        provider: endpoint.label === "deepseek" ? "deepseek" : "kimi",
        endpoint: endpoint.label, model: candidateModel, outcome: "pending",
      };
      recordAiAttempt(attempt);
      try {
        console.log(`[callKimiChat] attempt: endpoint=${endpoint.label}, model=${candidateModel}, timeout=${attemptTimeout}ms`);
        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), attemptTimeout);
        response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${endpoint.apiKey}`
          },
          body: JSON.stringify(body),
          signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
        });

        const duration = performance.now() - startAt;
        attempt.status = response.status;
        attempt.upstreamRequestId = upstreamErrorDetails(response).upstreamRequestId;

        if (response.ok) {
          const data = await response.json();
          const content = data.choices?.[0]?.message?.content || "";
          // JSON 模式下内容不合法（个别模型会无视 response_format 输出自由文本或被截断）：
          // 视为本次失败，换下一个候选模型/端点重试，而不是直接把坏内容抛给调用方
          if (responseJsonSchema || (!content && !data.choices?.[0]?.message?.tool_calls?.length)) {
            if (!content) {
              lastStatus = 200;
              lastErrorText = "RESPONSE_EMPTY";
              attempt.reason = "empty_response";
              if (endpoint.label !== "deepseek") noteKimiFailure("empty_response", hasImage);
              console.log(`[callKimiChat] empty content: endpoint=${endpoint.label}, model=${candidateModel}, duration=${duration}ms, finish=${data.choices?.[0]?.finish_reason}`);
              continue;
            }
            try {
              parseModelJson(content);
            } catch {
              lastStatus = 200;
              lastErrorText = "RESPONSE_NOT_JSON";
              attempt.reason = "invalid_json";
              if (endpoint.label !== "deepseek") noteKimiFailure("invalid_json", hasImage);
              console.log(`[callKimiChat] invalid json: endpoint=${endpoint.label}, model=${candidateModel}, duration=${duration}ms`);
              continue;
            }
          }
          if (endpoint.label !== "deepseek") noteKimiSuccess(hasImage);
          attempt.outcome = "success";
          console.log(`[callKimiChat] success: endpoint=${endpoint.label}, model=${candidateModel}, duration=${duration}ms`);
          return {
            endpoint: endpoint.label,
            baseUrl: endpoint.baseUrl,
            model: candidateModel,
            callId: attempt.callId,
            raw: data,
            content,
            message: data.choices?.[0]?.message || null,
            finishReason: data.choices?.[0]?.finish_reason || null
          };
        }

        lastStatus = response.status;
        attempt.status = response.status;
        lastErrorText = await response.text();
        Object.assign(attempt, upstreamErrorDetails(response, lastErrorText));
        if (endpoint.label !== "deepseek") noteKimiFailure(`http_${lastStatus}`, hasImage);
        console.log(`[callKimiChat] http error: endpoint=${endpoint.label}, model=${candidateModel}, status=${lastStatus}, duration=${duration}ms, reason=${attempt.reason}`);
        lastError = null;

        if (!shouldTryFallback(response.status, lastErrorText)) {
          const error = new Error(`Model upstream failed (${attempt.reason}, HTTP ${lastStatus})`);
          error.status = 502;
          throw error;
        }
      } catch (error) {
        const duration = performance.now() - startAt;
        lastError = error;
        attempt.reason ||= classifyAiError({ error });
        lastStatus = error?.status || 0;
        lastErrorText = error?.message || "Unknown request failure";
        if (endpoint.label !== "deepseek" && !signal?.aborted) {
          noteKimiFailure(attempt.reason || "exception", hasImage);
        }
        console.log(`[callKimiChat] exception: endpoint=${endpoint.label}, model=${candidateModel}, duration=${duration}ms, reason=${attempt.reason}`);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        attempt.elapsedMs = performance.now() - startAt;
        if (attempt.outcome === "pending") attempt.outcome = "error";
        recordAiAttempt(attempt);
      }
    }
  }

  console.log(`[callKimiChat] exhausted all attempts, lastStatus=${lastStatus}, reason=${classifyAiError({ status: lastStatus, errorText: lastErrorText, error: lastError })}`);

  signal?.throwIfAborted();
  if (lastError?.status && !shouldTryFallback(lastError.status, lastError.message || "")) {
    throw lastError;
  }

  const error = new Error(
    lastErrorText === "RESPONSE_NOT_JSON"
      ? "Kimi 返回内容不是合法 JSON"
      : lastErrorText === "RESPONSE_EMPTY"
        ? "Kimi 返回空内容（输出预算可能被推理耗尽，请调大 maxTokens 或重试）"
        : `Model upstream failed (${classifyAiError({ status: lastStatus, errorText: lastErrorText, error: lastError })}, HTTP ${lastStatus})`
  );
  error.status = 502;
  if (lastStatus === 200 && /RESPONSE_(?:EMPTY|NOT_JSON)/.test(lastErrorText)) error.code = "PLAN_JSON";
  throw error;
}

export async function invokeKimiText({
  prompt,
  systemPrompt,
  responseJsonSchema,
  model,
  models,
  temperature,
  maxTokens,
  fetchTimeout,
  endpointFetchTimeouts,
  signal,
  singleAttempt,
  withUsage = false,
  requireComplete = false,
  allowDeepSeekFallback = true,
  preferDeepSeek = false
}) {
  const messages = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  const result = await callKimiChat({
    messages,
    responseJsonSchema,
    model,
    models,
    temperature,
    maxTokens,
    fetchTimeout,
    endpointFetchTimeouts,
    signal,
    singleAttempt,
    allowDeepSeekFallback,
    preferDeepSeek
  });

  if(requireComplete && result.finishReason === "length")throw Object.assign(new Error("Output limit reached"),{code:"OUTPUT_LIMIT"});
  const usage = result.raw?.usage || null;

  if (withUsage) {
    const data = responseJsonSchema
      ? parseModelJson(result.content)
      : { text: result.content, model: result.model };
    return { data, usage, model: result.model, callId: result.callId };
  }

  if (responseJsonSchema) {
    return parseModelJson(result.content);
  }

  return { text: result.content, model: result.model };
}

export async function invokeKimiWebSearch(options = {}) {
  return runAiTaskContext("model.web_search", () => invokeKimiWebSearchInContext(options));
}

/** 从检索答案里再捞一层链接：工具 refs 有时只给栏目页，答案正文反而带具体详情页。 */
function extractContentReferences(content) {
  const text = String(content || "");
  const refs = [];
  const markdownRe = /\[([^\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/g;
  let match;
  while ((match = markdownRe.exec(text)) !== null) {
    if (match[2]) refs.push({ title: match[1].trim(), url: match[2].trim() });
  }
  const bareRe = /https?:\/\/[^\s<>"'）】」，。；)\]]+/g;
  while ((match = bareRe.exec(text)) !== null) {
    const url = match[0].replace(/[.,;:]+$/, "");
    if (url && !refs.some((ref) => ref.url === url)) refs.push({ title: "", url });
  }
  return refs;
}

async function invokeKimiWebSearchInContext({
  query,
  language = "zh",
  maxRounds = 6,
  fetchTimeout,
  // 整段联网检索的总时限：到点就带着已收集的来源返回，避免功能请求被检索拖死。
  totalTimeout,
  // 检索本身也优先走快速模型；K3 只作为该轮内的备选。
  models,
} = {}) {
  const systemPrompt = language === "en"
    ? "You are a research assistant. Use the builtin web search tool to answer with concise, up-to-date information. End with references. Prefer direct links to the specific document/detail page; never use homepages, category pages, search-result pages, or database entry pages as a source."
    : "你是一名联网研究助手。请使用内置联网搜索工具检索最新信息后作答，回答简洁并附上参考链接。优先给出能直接打开原文/详情页的具体链接；不要用首页、栏目页、搜索结果页或数据库入口页充当来源。";

  const tools = [
    {
      type: "builtin_function",
      function: { name: "$web_search" }
    }
  ];

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: query }
  ];

  const references = [];
  let finalContent = "";
  const rounds = Math.min(6, Math.max(1, Number(maxRounds) || 6));
  const deadline = Number(totalTimeout) > 0 ? Date.now() + Number(totalTimeout) : 0;

  for (let i = 0; i < rounds; i += 1) {
    if (deadline && Date.now() >= deadline) break;
    const remaining = deadline ? deadline - Date.now() : 0;
    const callTimeout = fetchTimeout
      ? (deadline ? Math.min(fetchTimeout, remaining) : fetchTimeout)
      : (deadline ? remaining : undefined);
    // AbortSignal 限制的是整轮耗时，防止 callKimiChat 在多个模型间把总时间拖长。
    const controller = deadline ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), Math.max(1, remaining)) : null;
    let result;
    try {
      result = await callKimiChat({
        messages,
        tools,
        temperature: 0.2,
        maxTokens: 3000,
        ...(models && models.length > 0 ? { models } : {}),
        ...(callTimeout ? { fetchTimeout: callTimeout } : {}),
        ...(controller ? { signal: controller.signal } : {})
      });
    } catch (error) {
      // 总时限用完，或已经拿到来源但后续总结失败时，保留已收集的来源（参考链接仍然可用），
      // 不把异常继续抛给功能主流程。
      if (controller?.signal.aborted || (deadline && Date.now() >= deadline) || references.length > 0) break;
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
    }

    const message = result.message;
    if (!message) break;

    messages.push(message);

    if (result.finishReason === "tool_calls" && Array.isArray(message.tool_calls)) {
      for (const toolCall of message.tool_calls) {
        let toolArgs = {};
        try {
          toolArgs = JSON.parse(toolCall.function?.arguments || "{}");
        } catch (_error) {
          toolArgs = {};
        }

        if (Array.isArray(toolArgs.refs)) {
          toolArgs.refs.forEach((ref) => {
            if (ref?.url) {
              references.push({
                title: ref.title || ref.url,
                url: ref.url
              });
            }
          });
        }

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          name: toolCall.function?.name,
          content: JSON.stringify(toolArgs)
        });
      }
      continue;
    }

    finalContent = message.content || "";
    break;
  }

  for (const ref of extractContentReferences(finalContent)) {
    if (ref.url) references.push({ title: ref.title || ref.url, url: ref.url });
  }

  const seen = new Set();
  const uniqueReferences = references.filter((ref) => {
    if (!ref?.url || seen.has(ref.url)) return false;
    seen.add(ref.url);
    return true;
  });

  return {
    answer: finalContent,
    references: uniqueReferences.slice(0, 20)
  };
}
