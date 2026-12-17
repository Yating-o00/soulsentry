// 塔罗搭子 · 塔罗解答：关于牌义、牌阵、正逆位与解读边界的任何问题，都可以在这里沟通。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { useBuddyState } from "./shared";
import "./tarot.css";

const QUICK_QUESTIONS = [
  "为什么我总抽到同一张牌？",
  "正位和逆位到底怎么理解？",
  "我该怎么向塔罗提问？",
  "这么多牌阵应该怎么选？",
  "抽到的牌和现实对不上怎么办？",
  "塔罗能预测未来吗？",
];

export default function TarotAnswerPanel({ buddy }) {
  const { state, patch } = useBuddyState(buddy.id);
  const queryClient = useQueryClient();
  const savedMessages = useMemo(() => (
    Array.isArray(state?.tarot?.qa_messages)
      ? state.tarot.qa_messages.filter((item) => item && (item.role === "user" || item.role === "assistant") && item.content)
      : []
  ), [state?.tarot?.qa_messages]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [crisis, setCrisis] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [savedMessages.length, sending]);

  const appendMessages = (items) => {
    const latestMine = queryClient.getQueryData(["buddies", "mine"]);
    const latestSaved = latestMine?.buddies?.[buddy.id]?.state?.tarot?.qa_messages;
    const base = Array.isArray(latestSaved) && latestSaved.length >= savedMessages.length ? latestSaved : savedMessages;
    patch({ tarot: { qa_messages: [...base, ...items].slice(-30) } });
  };

  const ask = async (override) => {
    const question = String(typeof override === "string" ? override : input).trim();
    if (!question || sending) return;
    setInput("");
    setError("");
    setCrisis(null);
    setSending(true);
    const history = savedMessages.slice(-10).map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.content || "").slice(0, 1000),
    }));
    appendMessages([{
      id: `qa-${Date.now()}-u`,
      role: "user",
      content: question,
      at: new Date().toISOString(),
    }]);
    try {
      const data = await httpRequest("/api/tarot/ask", {
        method: "POST",
        body: { question, history },
      });
      const answer = String(data?.answer || "").trim() || "我暂时没有组织好回答，可以换个说法再问一次。";
      appendMessages([{
        id: `qa-${Date.now()}-a`,
        role: "assistant",
        content: answer,
        at: new Date().toISOString(),
        source: data?.source || "ai",
        notice: data?.notice || "",
      }]);
    } catch (requestError) {
      if (requestError?.data?.crisis) setCrisis(requestError.data.crisis);
      setError(requestError?.data?.message || requestError?.message || "这次没有接上，再问一次试试");
      toast.error(requestError?.data?.message || "这次没有接上，再问一次试试");
    } finally {
      setSending(false);
    }
  };

  const clearMessages = () => {
    if (savedMessages.length === 0) return;
    if (!window.confirm("清空塔罗解答的对话记录？")) return;
    patch({ tarot: { qa_messages: [] } });
    setError("");
    setCrisis(null);
    toast.success("塔罗解答的对话已清空");
  };

  return (
    <div className="tarot-app">
      <div className="tarot-inner">
        <header className="tarot-answer-header">
          <div>
            <span className="tarot-kicker">TAROT GUIDE · 塔罗解答</span>
            <h2>关于塔罗的任何问题，都可以在这里问。</h2>
            <p>牌义、正逆位、牌阵怎么选、为什么总抽到同一张牌、怎么把象征带回现实——不替你做确定预测，只帮你把问题看得更清楚。</p>
          </div>
          {savedMessages.length > 0 && (
            <button type="button" className="tarot-ghost-btn" onClick={clearMessages}>
              <Trash2 size={13} /> 清空对话
            </button>
          )}
        </header>

        {savedMessages.length === 0 && (
          <section className="tarot-answer-welcome">
            <span className="tarot-answer-welcome-icon"><Sparkles size={17} /></span>
            <div>
              <strong>可以从这些问题开始</strong>
              <p>这里没有固定题库。像和一位懂塔罗的朋友聊天一样，把你的疑问说具体一点。</p>
            </div>
          </section>
        )}

        <div className="tarot-answer-messages">
          {savedMessages.length === 0 && (
            <div className="tarot-answer-quick">
              {QUICK_QUESTIONS.map((question) => (
                <button key={question} type="button" className="tarot-chip" disabled={sending} onClick={() => ask(question)}>
                  {question}
                </button>
              ))}
            </div>
          )}
          {savedMessages.map((message, index) => (
            <div key={message.id || `${message.role}-${index}`} className={`tarot-answer-row ${message.role === "assistant" ? "assistant" : "user"}`}>
              {message.role === "assistant" && <span className="tarot-answer-avatar" aria-hidden="true">✦</span>}
              <div className="tarot-answer-bubble">
                <p>{message.content}</p>
                {message.notice && <span className="tarot-answer-notice">{message.notice}</span>}
              </div>
            </div>
          ))}
          {sending && (
            <div className="tarot-answer-row assistant">
              <span className="tarot-answer-avatar" aria-hidden="true">✦</span>
              <div className="tarot-answer-bubble tarot-answer-thinking">
                <Loader2 size={13} className="animate-spin" /> 正在翻看牌义与你的问题…
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {savedMessages.length > 0 && (
          <div className="tarot-answer-more">
            {QUICK_QUESTIONS.slice(0, 4).map((question) => (
              <button key={question} type="button" className="tarot-chip" disabled={sending} onClick={() => ask(question)}>
                {question}
              </button>
            ))}
          </div>
        )}

        {crisis && (
          <div className="tarot-answer-crisis">
            <strong>{crisis.title || "先照顾此刻的安全"}</strong>
            <p>{crisis.reflection}</p>
            <ul>
              {(crisis.actions || []).map((item, index) => <li key={index}>· {item}</li>)}
            </ul>
          </div>
        )}
        {error && <p className="tarot-answer-error">{error}</p>}

        <form
          className="tarot-answer-form"
          onSubmit={(event) => {
            event.preventDefault();
            ask();
          }}
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value.slice(0, 500))}
            maxLength={500}
            placeholder="问任何塔罗相关问题，例如：为什么我总抽到月亮？"
            aria-label="输入塔罗问题"
            disabled={sending}
          />
          <button type="submit" className="tarot-primary-btn" disabled={!input.trim() || sending}>
            {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} 发送
          </button>
        </form>
        <p className="tarot-disclaimer">塔罗解答用于文化学习与自我反思，不做确定性预测，不替代医疗、法律、投资或危机决策。</p>
      </div>
    </div>
  );
}
