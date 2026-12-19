// 「我要全文」时直接展开已上传资料或来源网页的全文：
// - 后端只返回 material_id / url 这样的定位信息，避免几十万字撑爆搭子状态；
// - 组件按需读取全文，默认展开阅读，不再只给摘要或片段；
// - 资料可能很长，页面只渲染前 MAX_RENDER_CHARS 字，复制按钮仍可复制完整原文。
import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FileText, Loader2, RefreshCw } from "lucide-react";
import { httpRequest } from "@/api/httpClient";

const MAX_RENDER_CHARS = 200000;

export default function FullTextBlock({ source, buddyId, featureId, tint, className = "" }) {
  const [text, setText] = useState("");
  const [heading, setHeading] = useState(source?.name || source?.title || "原文全文");
  const [meta, setMeta] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const loadedKeyRef = useRef("");
  const accent = tint?.[2] || "#384877";
  const sourceKey = source
    ? source.type === "material"
      ? `material:${source.material_id}`
      : `source:${source.url}`
    : "";

  const load = async () => {
    if (!source || !buddyId || loading) return;
    setLoading(true);
    setError("");
    try {
      if (source.type === "material") {
        const data = await httpRequest(`/api/buddies/${buddyId}/materials/${source.material_id}/text`);
        const value = String(data?.material?.text || "");
        setText(value);
        setHeading(source.name || data?.material?.name || "已上传原文");
        setMeta(`已上传资料 · 全文 ${data?.material?.chars || value.length} 字`);
      } else {
        const data = await httpRequest(
          `/api/buddies/${buddyId}/features/${featureId}/source-text?url=${encodeURIComponent(source.url)}`
        );
        const value = String(data?.source?.text || "");
        setText(value);
        setHeading(source.title || data?.source?.title || "原文全文");
        setMeta(
          `${data?.source?.title || "来源网页"} · 已读取 ${data?.source?.chars || value.length} 字${
            data?.source?.truncated ? "（站点原文较长，已截取可读部分）" : ""
          }`
        );
      }
    } catch (err) {
      setError(err?.data?.message || err?.message || "读取原文失败，可以点「在浏览器打开」查看");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sourceKey || !buddyId || loadedKeyRef.current === sourceKey) return;
    loadedKeyRef.current = sourceKey;
    setText("");
    setHeading(source?.name || source?.title || "原文全文");
    setMeta("");
    setError("");
    setCopied(false);
    load();
    // 同一条结果重渲染不重复拉取；换了资料来源才重新读取。
  }, [sourceKey, buddyId]);

  if (!source) return null;
  const visibleText = text.length > MAX_RENDER_CHARS ? text.slice(0, MAX_RENDER_CHARS) : text;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("浏览器不允许复制，请手动选择文字");
    }
  };

  return (
    <section className={`overflow-hidden rounded-2xl border border-[#dbe4f3] bg-[#f7f9fd] ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e4ebf7] px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide" style={{ color: accent }}>
            <FileText className="h-3 w-3" />
            原文全文 · 不是摘要
          </div>
          <p className="mt-0.5 truncate text-[11px] font-medium text-stone-700">{heading}</p>
          {meta && <p className="mt-0.5 truncate text-[9px] text-stone-400">{meta}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {source.type === "source" && (
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 rounded-full border border-stone-200 bg-white px-2 py-1 text-[9px] text-stone-500 hover:text-stone-700"
            >
              <ExternalLink className="h-2.5 w-2.5" /> 浏览器打开
            </a>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-0.5 rounded-full border border-stone-200 bg-white px-2 py-1 text-[9px] text-stone-500 hover:text-stone-700 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <RefreshCw className="h-2.5 w-2.5" />}
            重新读取
          </button>
          {text && (
            <button
              type="button"
              onClick={copyAll}
              className="inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[9px] font-medium text-white"
              style={{ backgroundColor: accent }}
            >
              {copied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
              {copied ? "已复制" : "复制全文"}
            </button>
          )}
        </div>
      </div>

      {loading && !text && (
        <div className="flex items-center gap-2 px-3 py-5 text-[10px] text-stone-400">
          <Loader2 className="h-3 w-3 animate-spin" /> 正在读取全文…
        </div>
      )}
      {error && (
        <p className="mx-3 my-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] leading-relaxed text-rose-600">{error}</p>
      )}
      {text && (
        <div className="max-h-[55vh] overflow-y-auto px-3 py-2.5">
          <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-stone-700">{visibleText}</p>
          {text.length > MAX_RENDER_CHARS && (
            <p className="mt-2 rounded-lg bg-white px-2 py-1.5 text-[9px] leading-relaxed text-stone-400">
              全文共 {text.length} 字，这里展示前 {MAX_RENDER_CHARS} 字；点「复制全文」可取得完整原文。
            </p>
          )}
        </div>
      )}
    </section>
  );
}
