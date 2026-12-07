// 倾诉与回应：私密倾诉、匿名心事墙、回应练习。
import React, { useEffect, useState } from "react";
import { Bookmark, HeartHandshake, Loader2, MessageCircle, Mic, RefreshCw, Send, ShieldCheck, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { PanelCard, TintButton, useBuddyState } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";

const EMOTIONS = ["焦虑", "难过", "愤怒", "委屈", "孤独", "疲惫", "复杂", "说不清"];
const TABS = [
  { key: "listen", label: "倾诉", icon: MessageCircle },
  { key: "wall", label: "心事墙", icon: Users },
  { key: "practice", label: "回应练习", icon: HeartHandshake },
];

function timeLabel(value) {
  const text = String(value || "");
  return text ? text.replace("T", " ").slice(5, 16) : "";
}

function CrisisCard({ crisis }) {
  if (!crisis) return null;
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700"><ShieldCheck className="h-3.5 w-3.5" /> {crisis.title || "先确保你此刻的安全"}</div>
      <p className="mt-1 text-[11px] leading-6 text-stone-700">{crisis.reflection}</p>
      <ul className="mt-2 space-y-1">
        {(crisis.actions || []).map((item, index) => <li key={index} className="text-[10px] leading-5 text-rose-700">· {item}</li>)}
      </ul>
      <p className="mt-2 text-[9px] leading-relaxed text-rose-500">{crisis.disclaimer}</p>
    </div>
  );
}

function ListeningResponse({ response }) {
  if (!response) return null;
  if (response.risk === "high") return <CrisisCard crisis={response} />;
  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">回应</Badge>
          {response.safety === "watch" && <Badge tone="rose">先照顾安全</Badge>}
        </div>
        {response.stage_label && (
          <div className="mt-1 rounded-lg border border-[#e6dcec] bg-[#faf7fc] px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[8px] tracking-widest text-stone-400">当前阶段</span>
              <Badge tone="indigo">{response.stage_label}</Badge>
            </div>
            {response.stage_focus && <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{response.stage_focus}</p>}
            {response.stage_guidance?.length > 0 && (
              <ul className="mt-1 space-y-0.5">{response.stage_guidance.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-500">· {item}</li>)}</ul>
            )}
          </div>
        )}
        <div className="mt-1 text-[13px] font-semibold text-stone-900">{response.title}</div>
        <p className="mt-1 text-[11px] leading-6 text-stone-700">{response.reflection}</p>
        {response.validation && <p className="mt-1 text-[10px] leading-5 text-[#6b5a77]">{response.validation}</p>}
        {response.strength && (
          <div className="mt-1 rounded-lg bg-[#eef7f1] px-2.5 py-1.5">
            <div className="text-[8px] tracking-widest text-emerald-700">你身上的力量</div>
            <p className="mt-0.5 text-[10px] leading-5 text-emerald-800">{response.strength}</p>
          </div>
        )}
      </PanelCard>
      {response.needs?.length > 0 && (
        <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[9px] tracking-widest text-stone-400">可能没有被满足的需要</div>
          <div className="mt-1 flex flex-wrap gap-1">{response.needs.map((item) => <Badge key={item}>{item}</Badge>)}</div>
        </div>
      )}
      {response.questions?.length > 0 && (
        <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[9px] tracking-widest text-stone-400">可以继续问自己</div>
          <ul className="mt-1 space-y-0.5">{response.questions.map((item, index) => <li key={index} className="text-[10px] leading-5 text-stone-600">· {item}</li>)}</ul>
        </div>
      )}
      {response.actions?.length > 0 && (
        <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[9px] tracking-widest text-[#4d6180]">现在可以做</div>
          <ul className="mt-1 space-y-0.5">{response.actions.map((item, index) => <li key={index} className="text-[10px] leading-5 text-stone-600">· {item}</li>)}</ul>
        </div>
      )}
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{response.disclaimer}</p>
    </div>
  );
}

function WallPost({ post, onReply, replyDraft, setReplyDraft, replyOpen, setReplyOpen, sending }) {
  return (
    <div className="rounded-2xl border border-stone-100 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[10px] font-medium text-stone-700">{post.alias}</span>
        {post.emotion && <Badge>{post.emotion}</Badge>}
        <span className="ml-auto text-[8px] text-stone-400">{timeLabel(post.created_at)}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{post.body}</p>
      <div className="mt-1.5 flex items-center justify-between">
        <span className="text-[8px] text-stone-400">{post.reply_count || 0} 条回应</span>
        <button type="button" onClick={() => setReplyOpen(!replyOpen)} className="inline-flex items-center gap-1 text-[9px] text-[#7b6488]"><MessageCircle className="h-3 w-3" /> 回应</button>
      </div>
      {post.replies?.length > 0 && (
        <div className="mt-1.5 space-y-1.5 border-t border-stone-100 pt-1.5">
          {post.replies.map((reply) => (
            <div key={reply.id} className="rounded-lg bg-[#faf7fc] px-2 py-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-medium text-[#6b5a77]">{reply.alias}</span>
                <span className="text-[8px] text-stone-300">{timeLabel(reply.created_at)}</span>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-[10px] leading-5 text-stone-600">{reply.body}</p>
            </div>
          ))}
        </div>
      )}
      {replyOpen && (
        <div className="mt-1.5 flex gap-1.5">
          <input
            value={replyDraft}
            onChange={(event) => setReplyDraft(event.target.value.slice(0, 300))}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); if (!sending && replyDraft.trim()) onReply(post.id); } }}
            placeholder="写一句回应，不评判、不急着建议"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 px-2.5 py-1.5 text-[10px] outline-none focus:border-[#7b6488]"
          />
          <button type="button" disabled={sending || !replyDraft.trim()} onClick={() => onReply(post.id)} className="rounded-xl bg-[#5a4868] px-2.5 text-[9px] text-white disabled:opacity-50">
            {sending ? "发送中" : "发送"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function PsychologyListeningPanel({ buddy, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const savedEntries = Array.isArray(state?.psychology?.listening_entries) ? state.psychology.listening_entries : [];
  const [tab, setTab] = useState("listen");
  const [emotion, setEmotion] = useState("");
  const [intensity, setIntensity] = useState(3);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState("");
  const [voiceTarget, setVoiceTarget] = useState("private");
  const voice = useSpeechRecorder({
    onText: (spoken) => {
      const textValue = String(spoken || "").trim();
      if (!textValue) return;
      if (voiceTarget === "wall") setWallText((current) => `${current}${current ? " " : ""}${textValue}`.slice(0, 800));
      else if (voiceTarget === "practice") setPracticeText((current) => `${current}${current ? " " : ""}${textValue}`.slice(0, 600));
      else setText((current) => `${current}${current ? " " : ""}${textValue}`.slice(0, 1500));
    },
  });
  const toggleVoice = (target) => {
    setVoiceTarget(target);
    voice.toggle();
  };
  const [wallPosts, setWallPosts] = useState([]);
  const [wallLoading, setWallLoading] = useState(false);
  const [wallText, setWallText] = useState("");
  const [wallEmotion, setWallEmotion] = useState("");
  const [wallPublishing, setWallPublishing] = useState(false);
  const [replyOpen, setReplyOpen] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [sendingReply, setSendingReply] = useState("");
  const [cases, setCases] = useState([]);
  const [activeCase, setActiveCase] = useState(null);
  const [practiceText, setPracticeText] = useState("");
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const accent = tint?.[2] || "#5a4868";

  const loadWall = async () => {
    setWallLoading(true);
    try {
      const data = await httpRequest("/api/psychology/wall");
      setWallPosts(Array.isArray(data.posts) ? data.posts : []);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "心事墙暂时没有打开");
    } finally {
      setWallLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "wall" && wallPosts.length === 0 && !wallLoading) loadWall();
    if (tab === "practice" && cases.length === 0) {
      httpRequest("/api/psychology/reading?type=case")
        .then((data) => {
          const list = Array.isArray(data.entries) ? data.entries : [];
          setCases(list);
          if (list[0]) setActiveCase(list[0]);
        })
        .catch(() => toast.error("案例暂时没有加载出来"));
    }
  }, [tab]);

  const submitListening = async () => {
    if (!text.trim() || listening) {
      if (!text.trim()) toast.info("先写下你想说的话");
      return;
    }
    setListening(true);
    setError("");
    setResponse(null);
    try {
      const data = await httpRequest("/api/psychology/listen", {
        method: "POST",
        body: { text: text.trim(), emotion, intensity },
      });
      setResponse(data.response);
      const entry = {
        id: `listen_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        text: text.trim().slice(0, 500),
        emotion,
        response: data.response,
      };
      patch({ psychology: { listening_entries: [entry, ...savedEntries].slice(0, 8) } });
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "回应暂时没有准备好");
    } finally {
      setListening(false);
    }
  };

  const saveListeningNote = async () => {
    if (!response) return;
    try {
      const content = `阶段：${response.stage_label || "陪伴"}\n${response.stage_focus || ""}\n\n${response.title}\n\n${response.reflection}\n\n${response.strength ? `你身上的力量：${response.strength}\n\n` : ""}${response.validation || ""}\n\n需要：${(response.needs || []).join("、")}\n\n${(response.actions || []).map((item) => `· ${item}`).join("\n")}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: "心理倾诉 · 一次回应",
          content,
          plain_text: content,
          source_type: "psychology_listening",
          tags: ["心理倾诉", "心签"],
          metadata: { _extraFields: { source: "psychology_listening" } },
        },
      });
      toast.success("已存为心签");
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "心签没有存成");
    }
  };

  const publishWall = async () => {
    if (!wallText.trim() || wallPublishing) {
      if (!wallText.trim()) toast.info("写下你想发到心事墙的话");
      return;
    }
    setWallPublishing(true);
    try {
      const data = await httpRequest("/api/psychology/wall/posts", {
        method: "POST",
        body: { text: wallText.trim(), emotion: wallEmotion },
      });
      setWallPosts((current) => [data.post, ...current]);
      setWallText("");
      setWallEmotion("");
      toast.success("心事已匿名发出");
    } catch (requestError) {
      if (requestError?.data?.crisis) {
        setResponse(requestError.data.crisis);
        toast.error("先照顾此刻的安全");
      } else {
        toast.error(requestError?.data?.message || requestError?.message || "心事没有发出去");
      }
    } finally {
      setWallPublishing(false);
    }
  };

  const sendReply = async (postId) => {
    const body = String(replyDrafts[postId] || "").trim();
    if (!body || sendingReply) return;
    setSendingReply(postId);
    try {
      const data = await httpRequest(`/api/psychology/wall/posts/${encodeURIComponent(postId)}/replies`, {
        method: "POST",
        body: { text: body },
      });
      setWallPosts((current) => current.map((post) => (
        post.id === postId
          ? { ...post, replies: [...(post.replies || []), data.reply], reply_count: (post.reply_count || 0) + 1 }
          : post
      )));
      setReplyDrafts((current) => ({ ...current, [postId]: "" }));
      setReplyOpen((current) => ({ ...current, [postId]: false }));
      toast.success("回应已发出");
    } catch (requestError) {
      if (requestError?.data?.crisis) {
        setResponse(requestError.data.crisis);
      } else {
        toast.error(requestError?.data?.message || requestError?.message || "回应没有发出去");
      }
    } finally {
      setSendingReply("");
    }
  };

  const submitPractice = async () => {
    if (!activeCase || !practiceText.trim() || practiceLoading) {
      if (!practiceText.trim()) toast.info("先写下你的回应");
      return;
    }
    setPracticeLoading(true);
    setFeedback(null);
    try {
      const data = await httpRequest("/api/psychology/practice", {
        method: "POST",
        body: { case_text: `${activeCase.title}\n${activeCase.summary}`, response: practiceText.trim() },
      });
      setFeedback(data.feedback);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "反馈暂时没有准备好");
    } finally {
      setPracticeLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={MessageCircle} extra={<Badge tone="amber">陪伴式倾听 · 不替代专业帮助</Badge>}>倾诉与回应</SectionTitle>
        <p className="mt-1.5 text-[8px] leading-4 text-stone-400">每次回应会先判断你此刻更接近「照见、理解、接纳、提升」哪个阶段，再给对应的引导；危机表达会优先进入安全支持。</p>
        <div className="mt-2 flex gap-1 rounded-full bg-stone-100 p-1">
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[10px] font-medium ${tab === item.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
              >
                <Icon className="h-3 w-3" /> {item.label}
              </button>
            );
          })}
        </div>
      </PanelCard>

      {tab === "listen" && (
        <>
          <PanelCard>
            <SectionTitle icon={MessageCircle}>我想被听见</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1">
              {EMOTIONS.map((item) => (
                <button key={item} type="button" onClick={() => setEmotion(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${emotion === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={emotion === item ? { backgroundColor: accent } : undefined}>{item}</button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[9px] text-stone-400">
              强度
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" onClick={() => setIntensity(value)} className={`h-6 w-6 rounded-full border text-[9px] ${intensity === value ? "border-transparent bg-stone-800 text-white" : "border-stone-200 text-stone-500"}`}>{value}</button>
              ))}
            </div>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); submitListening(); } }}
              rows={5}
              maxLength={1500}
              placeholder="发生了什么，你此刻最难受/最在意的是什么？不用组织得很完整。回车直接发送。"
              className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] leading-6 outline-none focus:border-[#7b6488]"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[8px] text-stone-400">私密内容，不会进入心事墙</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => toggleVoice("private")} disabled={voice.transcribing} className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[9px] ${voice.recording ? "border-rose-300 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"}`}>
                  {voice.transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className="h-3 w-3" />}
                  {voice.transcribing ? "识别中" : voice.recording ? "停止" : "语音"}
                </button>
                <TintButton tint={tint} onClick={submitListening} disabled={listening} className="!min-h-[34px] !px-3 text-[10px]">
                  {listening ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />}
                  {listening ? "在听…" : "说给它听"}
                </TintButton>
              </div>
            </div>
            {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
          </PanelCard>
          {response && (
            <>
              <ListeningResponse response={response} />
              {response.risk !== "high" && (
                <button type="button" onClick={saveListeningNote} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500"><Bookmark className="h-3 w-3" /> 存为心签</button>
              )}
            </>
          )}
          {savedEntries.length > 0 && (
            <PanelCard>
              <SectionTitle icon={Sparkles} extra={<span className="text-[9px] text-stone-400">{savedEntries.length} 次</span>}>最近倾诉</SectionTitle>
              <div className="mt-2 space-y-1.5">
                {savedEntries.slice(0, 5).map((entry) => (
                  <button key={entry.id} type="button" onClick={() => { setResponse(entry.response); setText(entry.text); setEmotion(entry.emotion || ""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="w-full rounded-xl border border-stone-100 px-2.5 py-2 text-left">
                    <div className="flex items-center justify-between gap-2"><span className="text-[9px] text-stone-500">{entry.emotion || "倾诉"}</span><span className="text-[8px] text-stone-300">{timeLabel(entry.at)}</span></div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-5 text-stone-600">{entry.text}</p>
                  </button>
                ))}
              </div>
            </PanelCard>
          )}
        </>
      )}

      {tab === "wall" && (
        <>
          <PanelCard>
            <SectionTitle icon={Users} extra={<button type="button" onClick={loadWall} className="inline-flex items-center gap-1 text-[9px] text-stone-400"><RefreshCw className="h-3 w-3" /> 刷新</button>}>匿名心事墙</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1">
              {EMOTIONS.map((item) => (
                <button key={item} type="button" onClick={() => setWallEmotion(item)} className={`rounded-full border px-2 py-0.5 text-[8px] ${wallEmotion === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={wallEmotion === item ? { backgroundColor: accent } : undefined}>{item}</button>
              ))}
            </div>
            <textarea
              value={wallText}
              onChange={(event) => setWallText(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); publishWall(); } }}
              rows={3}
              maxLength={800}
              placeholder="匿名写下此刻的心事，其他人可以回应你。回车直接发布。"
              className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] leading-6 outline-none focus:border-[#7b6488]"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[8px] text-stone-400">只显示匿名别名，不公开账号信息</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => toggleVoice("wall")} disabled={voice.transcribing} className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2 text-[8px] ${voice.recording ? "border-rose-300 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"}`}>
                  {voice.transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className="h-3 w-3" />}
                  {voice.transcribing ? "识别中" : voice.recording ? "停止" : "语音"}
                </button>
                <button type="button" onClick={publishWall} disabled={wallPublishing} className="rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>{wallPublishing ? "发布中…" : "匿名发布"}</button>
              </div>
            </div>
          </PanelCard>
          {wallLoading ? (
            <div className="flex items-center gap-2 py-5 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在打开心事墙…</div>
          ) : wallPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 px-3 py-6 text-center text-[10px] text-stone-400">还没有人写下心事。你可以做第一个。</div>
          ) : (
            <div className="space-y-2">
              {wallPosts.map((post) => (
                <WallPost
                  key={post.id}
                  post={post}
                  onReply={sendReply}
                  replyDraft={replyDrafts[post.id] || ""}
                  setReplyDraft={(value) => setReplyDrafts((current) => ({ ...current, [post.id]: value }))}
                  replyOpen={Boolean(replyOpen[post.id])}
                  setReplyOpen={(value) => setReplyOpen((current) => ({ ...current, [post.id]: value }))}
                  sending={sendingReply === post.id}
                />
              ))}
            </div>
          )}
          {response?.risk === "high" && <CrisisCard crisis={response} />}
        </>
      )}

      {tab === "practice" && (
        <>
          <PanelCard>
            <SectionTitle icon={HeartHandshake}>回应练习</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1">
              {cases.map((item) => (
                <button key={item.id} type="button" onClick={() => { setActiveCase(item); setFeedback(null); setPracticeText(""); }} className={`rounded-full border px-2 py-0.5 text-[8px] ${activeCase?.id === item.id ? "border-transparent bg-[#5a4868] text-white" : "border-stone-200 text-stone-500"}`}>{item.title}</button>
              ))}
            </div>
            {activeCase && (
              <div className="mt-2 rounded-xl border border-stone-100 bg-[#faf7fc] px-3 py-2">
                <div className="text-[11px] font-medium text-stone-800">{activeCase.title}</div>
                <p className="mt-1 text-[10px] leading-5 text-stone-600">{activeCase.summary}</p>
                {activeCase.prompt && <p className="mt-1 text-[9px] text-[#6b5a77]">{activeCase.prompt}</p>}
              </div>
            )}
            <textarea
              value={practiceText}
              onChange={(event) => setPracticeText(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); submitPractice(); } }}
              rows={4}
              maxLength={600}
              placeholder="如果对方坐在你面前，你会怎么回应？回车直接提交。"
              className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] leading-6 outline-none focus:border-[#7b6488]"
            />
            <div className="mt-2 flex items-center gap-1.5">
              <button type="button" onClick={() => toggleVoice("practice")} disabled={voice.transcribing} className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2 text-[8px] ${voice.recording ? "border-rose-300 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"}`}>
                {voice.transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className="h-3 w-3" />}
                {voice.transcribing ? "识别中" : voice.recording ? "停止" : "语音"}
              </button>
              <button type="button" onClick={submitPractice} disabled={practiceLoading || !activeCase} className="rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>{practiceLoading ? "正在看你的回应…" : "看看我的回应"}</button>
            </div>
          </PanelCard>
          {feedback && (
            <PanelCard>
              <div className="flex flex-wrap gap-1"><Badge tone="indigo">回应反馈</Badge><Badge>{feedback.overall}/5</Badge></div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {Object.entries({ empathy: "共情", curiosity: "好奇", respect: "尊重", advice: "建议时机" }).map(([key, label]) => (
                  <div key={key} className="rounded-xl bg-[#faf7fc] px-2.5 py-2">
                    <div className="flex items-center justify-between text-[9px] text-stone-500"><span>{label}</span><span className="font-semibold text-stone-800">{feedback.scores[key]}/5</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full" style={{ width: `${feedback.scores[key] * 20}%`, backgroundColor: accent }} /></div>
                  </div>
                ))}
              </div>
              <ul className="mt-2 space-y-1">{feedback.feedback.map((item, index) => <li key={index} className="text-[10px] leading-5 text-stone-600">· {item}</li>)}</ul>
              {feedback.better_response && <div className="mt-2 rounded-xl bg-[#f7f2fa] px-3 py-2"><div className="text-[8px] tracking-widest text-[#7b6488]">可以这样说</div><p className="mt-0.5 text-[10px] leading-5 text-stone-600">{feedback.better_response}</p></div>}
              {feedback.next_try && <p className="mt-1.5 text-[9px] text-stone-400">下一次：{feedback.next_try}</p>}
              <p className="mt-1 text-[8px] leading-relaxed text-stone-400">{feedback.disclaimer}</p>
            </PanelCard>
          )}
        </>
      )}
    </div>
  );
}
