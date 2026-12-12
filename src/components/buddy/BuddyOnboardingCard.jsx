// 搭子空间首聊画像：认领后不填问卷，先在首页和搭子聊几句。
// 不想回答的问题可以跳过；回答会写回领域档案，并按搭子类型落到具体面板状态。
import React, { useMemo, useState } from "react";
import { Check, Loader2, SkipForward, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import Orb from "@/components/buddy/Orb";
import {
  buddyDesignFocus,
  buildOnboardingPlan,
  buildOnboardingStatePatch,
  isSkipAnswer,
  onboardingQuestions,
} from "@/lib/buddyOnboarding";
import { useBuddyState } from "@/components/buddy/panels/shared";

export default function BuddyOnboardingCard({ buddy, profile, tint, onComplete }) {
  const queryClient = useQueryClient();
  const { state, patch } = useBuddyState(buddy.id);
  const questions = useMemo(() => onboardingQuestions(buddy), [buddy]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");

  const current = step < questions.length ? questions[step] : null;
  const gender = profile?.persona || buddy.defaultPersona || "gentle";
  const intro = buddy.greeting?.[gender] || buddy.greeting?.gentle || "先聊聊你的情况，我会按你的目标安排方案。";
  const designFocus = useMemo(() => buddyDesignFocus(buddy), [buddy]);

  const advance = () => {
    setInput("");
    setStep((value) => Math.min(questions.length, value + 1));
  };

  const answer = (value) => {
    const text = String(value || "").trim();
    if (!text) return;
    if (isSkipAnswer(text)) {
      advance();
      return;
    }
    if (current) setAnswers((previous) => ({ ...previous, [current.key]: text }));
    advance();
  };

  const skip = () => advance();

  const finalize = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const planData = buildOnboardingPlan(buddy, answers);
      await httpRequest(`/api/buddies/${buddy.id}/profile-answers`, {
        method: "POST",
        body: {
          answers,
          plan_title: planData.title,
          plan_lines: planData.lines,
        },
      });
      const statePatch = buildOnboardingStatePatch(buddy, answers, state);
      if (Object.keys(statePatch).length > 0) patch(statePatch);
      queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      queryClient.invalidateQueries({ queryKey: ["buddies"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      setPlan(planData);
      toast.success("专属方案已生成，可以随时继续补充");
    } catch (requestError) {
      const message = requestError?.data?.message || requestError?.message || "方案暂时没有生成，再试一次";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const progress = plan ? questions.length : Math.min(step + (current ? 1 : 0), questions.length);

  return (
    <section className="rounded-2xl border border-[#dbe4f3] bg-white p-3.5 shadow-[0_1px_2px_rgba(36,36,36,0.04)]">
      {!plan && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] tracking-widest text-[#4d6180]">先认识一下 · 可跳过</div>
              <h2 className="mt-0.5 text-[15px] font-semibold text-stone-900">让{buddy.name}按你的情况来</h2>
            </div>
            <span className="shrink-0 rounded-full bg-[#eef2ff] px-2 py-0.5 text-[9px] text-[#384877]">
              {progress}/{questions.length}
            </span>
          </div>

          <div className="mt-2.5 flex items-start gap-2">
            <Orb size={32} tint={tint} />
            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-[#f7f9fd] px-3 py-2">
              <p className="text-[10px] leading-5 text-stone-600">{intro}</p>
              {designFocus && (
                <p className="mt-1 text-[9px] leading-4 text-[#4d6180]">
                  会结合你的回答，用「{designFocus}」来安排。
                </p>
              )}
              <p className="mt-1 text-[9px] leading-4 text-stone-400">不想回答的问题可以直接跳过，之后也能在对话里慢慢补充。</p>
            </div>
          </div>
        </>
      )}

      {!plan && current && (
        <>
          <div className="mt-2 flex items-start gap-2">
            <Orb size={32} tint={tint} />
            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-stone-100 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(36,36,36,0.04)]">
              <div className="text-[8px] tracking-widest text-stone-400">第 {step + 1} 个问题</div>
              <p className="mt-0.5 text-[11px] leading-5 text-stone-800">{current.ask}</p>
            </div>
          </div>

          {current.chips?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
              {current.chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => answer(chip)}
                  className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] text-stone-600 transition-colors hover:border-[#384877] hover:text-[#384877]"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {current.allowInput && (
            <form
              className="mt-2 flex gap-1.5 pl-10"
              onSubmit={(event) => {
                event.preventDefault();
                answer(input);
              }}
            >
              <input
                value={input}
                onChange={(event) => setInput(event.target.value.slice(0, 80))}
                placeholder="也可以自己说一句…"
                className="min-h-[34px] min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              />
              <button type="submit" disabled={!input.trim()} className="min-h-[34px] shrink-0 rounded-full bg-[#384877] px-3 text-[10px] font-medium text-white disabled:opacity-40">
                回答
              </button>
            </form>
          )}

          <div className="mt-2 flex items-center justify-between gap-2 pl-10">
            <button type="button" onClick={skip} className="inline-flex items-center gap-1 text-[9px] text-stone-400 hover:text-stone-600">
              <SkipForward className="h-3 w-3" /> 这个问题先跳过
            </button>
            <button type="button" onClick={finalize} disabled={saving} className="text-[9px] text-[#384877] disabled:opacity-50">
              先这样开始
            </button>
          </div>
        </>
      )}

      {!plan && !current && (
        <div className="mt-2 rounded-xl bg-[#f7f9fd] px-3 py-2.5">
          <p className="text-[10px] leading-5 text-stone-600">问题已经问完了。现在按你回答的部分生成专属方案；没回答的部分会用默认节奏。</p>
          <button
            type="button"
            onClick={finalize}
            disabled={saving}
            className="mt-2 inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-full bg-[#384877] px-3 text-[10px] font-medium text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            {saving ? "正在生成专属方案…" : "生成我的专属方案"}
          </button>
        </div>
      )}

      {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[9px] leading-4 text-rose-600">{error}</p>}

      {plan && (
        <div className="mt-2 rounded-2xl bg-[#384877] p-3 text-[#FAF9F7]">
          <div className="text-[8px] tracking-widest opacity-70">按你的情况生成</div>
          <h3 className="mt-0.5 text-[13px] font-semibold">{plan.title}</h3>
          <ul className="mt-2 space-y-1">
            {plan.lines.map((line) => (
              <li key={line} className="flex items-start gap-1.5 text-[9px] leading-4 opacity-90">
                <Check className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                {line}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onComplete}
            className="mt-2.5 inline-flex min-h-[32px] w-full items-center justify-center gap-1 rounded-full bg-[#FAF9F7] text-[10px] font-medium text-stone-900"
          >
            <Check className="h-3 w-3" /> 开启陪伴
          </button>
        </div>
      )}
    </section>
  );
}
