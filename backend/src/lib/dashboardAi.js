import {reserveModelAttempt} from './modelBudget.js';
import { activateAiContext, classifyAiError, getAiContext, recordAiAttempt, runAiModelCall, runAiTaskContext, upstreamErrorDetails } from "./aiContext.js";
import { invokeKimiText, parseModelJson } from "./kimi.js";
import { withChinaTimeContext } from "./chinaTime.js";

// Internal default for companion chat, planning and memory jobs. Only trusted
// server-side callers or the gated, validated chat experiment can override it.
const DEFAULT_DASHBOARD_AI_PROVIDER = "kimi";

export function resolveDashboardAiProvider(provider) {
  const selected = provider ?? getAiContext()?.provider ?? (process.env.CHAT_AI_PROVIDER?.trim() || DEFAULT_DASHBOARD_AI_PROVIDER);
  if (selected !== "kimi" && selected !== "deepseek") throw new Error(`Unsupported chat AI provider: ${selected}`);
  return selected;
}

export async function invokeDashboardAi(options, configuration = {}) {
  return runAiTaskContext("model.dashboard", () => invokeDashboardAiInContext(options, configuration));
}

async function invokeDashboardAiInContext(options, { provider: internalProvider, model: internalModel } = {}) {
  activateAiContext();
  const provider = resolveDashboardAiProvider(internalProvider);
  // Kimi 主用，DeepSeek 兜底：Kimi 欠费/超时/空内容时由 callKimiChat 自动切换，
  // 不再直接把失败抛给 flowChat 去走本地模板话术
  if (provider === "kimi") return invokeKimiText({ ...options, allowDeepSeekFallback: true });

  return runAiModelCall(() => invokeDeepSeek(options, internalModel));
}

async function invokeDeepSeek(options, internalModel) {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key) throw new Error("DEEPSEEK_API_KEY is not configured");
  const model = internalModel ?? (process.env.DEEPSEEK_MODEL?.trim() || "deepseek-chat");
  const baseUrl = (process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com/v1").replace(/\/+$/, "");
  const messages = withChinaTimeContext(options.systemPrompt
    ? [{ role: "system", content: options.systemPrompt }, { role: "user", content: options.prompt }]
    : [{ role: "user", content: options.prompt }]);

  const startedAt = performance.now();
  const attempt = { provider: "deepseek", endpoint: "deepseek", model, outcome: "pending" };
  const attemptTimeout=reserveModelAttempt(options.fetchTimeout||30000,options.signal);
  recordAiAttempt(attempt);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages,
        response_format: { type: "json_object" },
        temperature: options.temperature,
        max_tokens: options.maxTokens,
      }),
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(attemptTimeout)])
        : AbortSignal.timeout(attemptTimeout),
    });
    attempt.status = response.status;
    attempt.upstreamRequestId = upstreamErrorDetails(response).upstreamRequestId;
    if (!response.ok) {
      Object.assign(attempt, upstreamErrorDetails(response, await response.text()));
      throw Object.assign(new Error(`DeepSeek upstream failed (${attempt.reason}, HTTP ${response.status})`),{status:response.status,retryAfterMs:Number(response.headers.get('retry-after'))*1000});
    }
    const result = await response.json();
    if(typeof result.model==='string'&&result.model.length<=200)attempt.model=result.model;
    if(options.requireComplete && result.choices?.[0]?.finish_reason === "length")throw Object.assign(new Error("Output limit reached"),{code:"OUTPUT_LIMIT"});
    const content = result.choices?.[0]?.message?.content;
    if (!content) { attempt.reason = "empty_response"; throw Object.assign(new Error("DeepSeek returned an empty response"), { code: "PLAN_JSON", usage: result.usage }); }
    try {
      const data = parseModelJson(content);
      attempt.outcome = "success";
      console.log(`[dashboardAi] provider=deepseek model=${model} success`);
      return { data, usage: result.usage || null, model:attempt.model, callId: attempt.callId };
    } catch {
      attempt.reason = "invalid_json";
      // Even malformed output can be billed.
      throw Object.assign(new Error("DeepSeek returned invalid JSON"), { code: "PLAN_JSON", usage: result.usage });
    }
  } catch (error) {
    attempt.reason ||= classifyAiError({ error });
    throw error;
  } finally {
    attempt.elapsedMs = performance.now() - startedAt;
    if (attempt.outcome === "pending") attempt.outcome = "error";
    recordAiAttempt(attempt);
  }
}
