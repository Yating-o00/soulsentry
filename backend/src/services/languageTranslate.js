// 口语搭子「同声传译」后端：
// 不预设场景，按用户正在经历的真实对话逐句翻译：中文→地道目标语言，或目标语言→中文，
// 同时给出专业 native 表达、沟通提示与对方可能的回应，并自动概括这段真实沟通的场景。

import { invokeKimiText, FAST_TEXT_MODELS } from "../lib/kimi.js";
import {
  normalizeTheaterLevel,
  normalizeTheaterLanguage,
  theaterCleanText as cleanText,
  theaterLanguageMeta,
  theaterLevelMeta,
} from "../../../shared/languageTheater.js";
import {
  sanitizeTranslateHistory,
  sanitizeTranslateResult,
  translateTargetText,
} from "../../../shared/languageTranslate.js";

const HISTORY_LIMIT = 3;

export function buildTranslateSystemPrompt({ language = "en-US" } = {}) {
  const meta = theaterLanguageMeta(normalizeTheaterLanguage(language));
  return `你是专业同声传译员与地道表达教练，擅长在真实生活里帮助用户即时听懂、开口沟通。
目标语言：${meta.nameForAI}。
用户没有预先设定场景，你要从用户此刻说的话和前面的沟通记录里理解真实情境，不要套用预设场景。
你的职责：
1. 先判断用户这句话的源语言：中文输入时给出自然、专业、母语者会说的${meta.label}表达；${meta.label}输入时给出准确通顺的中文翻译。
2. 翻译以传达真实交际意图为先，不要逐字直译；注意语气、礼貌程度、真实场景习惯与常用搭配。
3. 给出多条专业且 native 的目标语言说法，标明语体（如地道、礼貌、简洁、正式）和适用场合；中文解释要清楚。
4. 站在帮助用户继续沟通的角度，提示对方可能怎么回应、用户需要注意什么。
5. 不编造事实、价格、条款或医疗法律结论；用户原意里没有的信息不要擅自添加。
6. 只输出严格 JSON，不要 markdown、代码块或任何额外文字。`;
}

export function buildTranslatePrompt({
  text = "",
  language = "en-US",
  level = "beginner",
  history = [],
} = {}) {
  const lang = normalizeTheaterLanguage(language);
  const meta = theaterLanguageMeta(lang);
  const safeLevel = normalizeTheaterLevel(level);
  const levelMeta = theaterLevelMeta(safeLevel);
  const safeText = cleanText(text, 800);
  const historyLines = sanitizeTranslateHistory(history)
    .slice(0, HISTORY_LIMIT)
    .map((entry, index) => `${index + 1}. ${entry.source_text} → ${entry.translation}`)
    .join("\n");
  return `目标语言：${meta.nameForAI}
用户水平：${levelMeta.label}（${levelMeta.cefr}）——${levelMeta.description}
${historyLines ? `这段真实沟通里刚才的逐句同传记录（保持术语、人物与情境连贯，并据此更新场景概括）：\n${historyLines}\n` : "这是这段真实沟通的第一句，请从这句话理解用户正在经历的真实场景。"}
用户这句话：${safeText}

请输出严格 JSON：
{
  "direction": "to_target|to_native（to_target=中文译成目标语言；to_native=目标语言译成中文）",
  "scene_title": "根据这段真实沟通自动概括的场景名（20字内，如 咖啡店点单、机场值机、租房沟通；没有足够信息可留空）",
  "source_text": "用户原句（忠实保留，不改写）",
  "translation": "主译文：to_target 时用专业、自然、母语者会说的${meta.label}；to_native 时用准确通顺的中文",
  "native_expressions": [
    {"text": "目标语言的另一种专业/native说法", "translation": "中文意思", "style": "地道|礼貌|简洁|正式", "note": "什么场合、什么语气下用"}
  ],
  "tips": ["沟通、语气、文化或易错点提示（中文，简短具体）"],
  "reply_suggestions": [
    {"text": "对方接下来可能说的${meta.label}句子", "translation": "中文意思", "note": "用户该怎么理解或接话"}
  ]
}
要求：
- native_expressions 给 2 条即可，必须与主译文不同且覆盖不同语气；目标语言必须是 native 表达，中文翻译必须准确。
- tips 给 2 条简短实用的建议，不要空话。
- reply_suggestions 给 2 条：to_target 时是对方可能怎么回应；to_native 时是你可以怎么接话。
- 全文务必精简，控制在 350 字以内，保证实时返回速度。
- ${meta.label}难度贴合「${levelMeta.label}」水平，但表达要专业、地道，不用生硬直译；不得在 JSON 外输出文字。`;
}

export async function interpretRealtimeText({
  text = "",
  language = "en-US",
  level = "beginner",
  history = [],
} = {}) {
  const safeText = cleanText(text, 800);
  if (!safeText) {
    const error = new Error("先输入或说一句要翻译的话");
    error.status = 400;
    throw error;
  }
  const lang = normalizeTheaterLanguage(language);
  const safeLevel = normalizeTheaterLevel(level);
  const safeHistory = sanitizeTranslateHistory(history).slice(0, HISTORY_LIMIT);
  let raw = null;
  try {
    raw = await invokeKimiText({
      systemPrompt: buildTranslateSystemPrompt({ language: lang }),
      prompt: buildTranslatePrompt({
        text: safeText,
        language: lang,
        level: safeLevel,
        history: safeHistory,
      }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1400,
      temperature: 0.2,
      fetchTimeout: 12000,
      // 实时翻译对延迟敏感：直接走 DeepSeek 快速通道，避免 Kimi 推理模型先等十几秒再降级。
      preferDeepSeek: true,
    });
  } catch (error) {
    console.warn("[language-translate] 同声传译失败:", error?.message || error);
    const failure = new Error("同声传译暂时不可用，请稍后再试或换一句话");
    failure.status = 502;
    failure.code = "TRANSLATE_FAILED";
    throw failure;
  }
  const result = sanitizeTranslateResult(raw, { text: safeText, language: lang });
  if (!result.source_text || !result.translation) {
    const failure = new Error("这次没有拿到可用的译文，请再试一次");
    failure.status = 502;
    failure.code = "TRANSLATE_FAILED";
    throw failure;
  }
  return result;
}

export { sanitizeTranslateResult, translateTargetText };
