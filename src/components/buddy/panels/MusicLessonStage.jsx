// 音乐教学搭子的动画课堂：把首页的场景 / 清单 / 计划排成可播放的课节，
// 用五线谱、浮动音符、节拍器和逐节切换来替代静态卡片；同时保留文字版入口。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check, Music2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, Wand2,
} from "lucide-react";

const NOTE_FREQUENCIES = [261.63, 293.66, 329.63, 392.0, 440.0];
const AUTO_ADVANCE_MS = 4200;
const FLOATING_NOTES = ["♪", "♫", "♩", "♬", "♪"];

export default function MusicLessonStage({
  buddy, home = {}, slides = [], tint,
  checkedItems = [], onToggleCheck, onSend, onPrefill, onAttach, onShowText,
}) {
  const accent = tint?.[2] || "#384877";
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const audioRef = useRef(null);

  const checkedSet = useMemo(() => new Set(checkedItems), [checkedItems]);
  const quickActions = Array.isArray(home?.quick_actions) ? home.quick_actions : [];
  const checklist = Array.isArray(home?.checklist) ? home.checklist : [];
  const doneCount = checklist.filter((item) => checkedSet.has(item)).length;
  const safeIndex = slides.length > 0 ? Math.max(0, Math.min(index, slides.length - 1)) : 0;
  const slide = slides[safeIndex] || {};

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [buddy?.id, slides.length]);

  useEffect(() => () => {
    try {
      audioRef.current?.close?.();
    } catch (_error) {
      // 浏览器回收音频上下文时忽略
    }
    audioRef.current = null;
  }, []);

  const ensureAudio = useCallback(() => {
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioRef.current) audioRef.current = new Ctor();
    if (audioRef.current.state === "suspended") {
      audioRef.current.resume?.().catch?.(() => {});
    }
    return audioRef.current;
  }, []);

  const playNote = useCallback((position = 0) => {
    if (!soundOn) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.value = NOTE_FREQUENCIES[Math.abs(position) % NOTE_FREQUENCIES.length];
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.5);
    } catch (_error) {
      // 音频失败不影响动画
    }
  }, [ensureAudio, soundOn]);

  useEffect(() => {
    if (!playing || slides.length <= 1) return undefined;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [playing, slides.length]);

  useEffect(() => {
    if (playing) playNote(safeIndex);
  }, [playing, safeIndex, playNote]);

  const goTo = (next) => {
    if (slides.length === 0) return;
    const normalized = ((next % slides.length) + slides.length) % slides.length;
    setIndex(normalized);
    if (!playing) playNote(normalized);
  };

  const togglePlay = () => {
    ensureAudio();
    setPlaying((current) => !current);
  };

  const toggleSound = () => {
    setSoundOn((current) => {
      if (!current) ensureAudio();
      return !current;
    });
  };

  const askBuddy = () => {
    const prompt = slide.prompt || `请带我练习「${slide.title || "今天的一节"}」。`;
    onSend?.(prompt);
  };

  const toggleCurrentCheck = () => {
    if (!slide.checkItem) return;
    onToggleCheck?.(slide.checkItem, !checkedSet.has(slide.checkItem));
  };

  const runQuickAction = (action) => {
    if (!action?.prompt) return;
    if (action.attach) {
      onPrefill?.(action.prompt);
      onAttach?.();
      return;
    }
    onSend?.(action.prompt);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-2 px-3.5 pt-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[9px] tracking-[0.18em] text-stone-400">
            <Music2 className="h-3 w-3" /> 音乐课堂 · 动画
            {home.level && (
              <span className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 tracking-normal text-stone-400">
                {home.level}
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-[16px] font-semibold text-stone-900">
            {home.title || `${buddy?.name || "搭子"} · 今天`}
          </h3>
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">
            {home.subtitle || "跟着课节一格格练，动画会陪你把今天走完。"}
          </p>
        </div>
        {onShowText && (
          <button
            type="button"
            onClick={onShowText}
            className="shrink-0 rounded-full border border-stone-200 px-2 py-0.5 text-[9px] text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
          >
            文字版
          </button>
        )}
      </div>

      <div className="p-3">
        <div
          className="relative overflow-hidden rounded-2xl px-4 pb-3 pt-3 text-white"
          style={{ background: `linear-gradient(135deg, #0d1524 0%, #0d1524 55%, ${accent}33 100%)` }}
        >
          {!reduceMotion && FLOATING_NOTES.map((note, i) => (
            <motion.span
              key={`${note}-${i}`}
              aria-hidden="true"
              className="pointer-events-none absolute select-none text-white/15"
              style={{ left: `${8 + i * 20}%`, top: `${12 + ((i * 23) % 55)}%`, fontSize: `${18 + (i % 3) * 8}px` }}
              animate={{ y: [0, -9, 0], opacity: [0.2, 0.6, 0.2] }}
              transition={{ duration: 4 + i * 0.7, repeat: Infinity, delay: i * 0.5, ease: "easeInOut" }}
            >
              {note}
            </motion.span>
          ))}

          <div className="pointer-events-none absolute inset-x-0 top-3 h-16 opacity-40" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((line) => (
              <div
                key={line}
                className="absolute left-0 right-0 h-px bg-white/20"
                style={{ top: `${8 + line * 12}px` }}
              />
            ))}
          </div>

          {!reduceMotion && (
            <div className="pointer-events-none absolute right-4 top-4 h-9 w-9 rounded-full border border-white/15" aria-hidden="true">
              <motion.div
                className="absolute bottom-1 left-1/2 h-4 w-[1.5px] origin-bottom rounded-full bg-white/60"
                animate={{ rotate: [-32, 32, -32] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${slide.id || "slide"}-${safeIndex}`}
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? {} : { opacity: 0, y: -12 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
              className="relative"
              aria-live="polite"
            >
              <div className="flex items-center gap-1.5 text-[9px] text-white/50">
                <span className="rounded-full bg-white/10 px-2 py-0.5">
                  第 {safeIndex + 1} / {Math.max(1, slides.length)} 节
                </span>
                <span>
                  {slide.kind === "check" ? "练习清单" : slide.kind === "scenario" ? "今日场景" : "今日计划"}
                </span>
              </div>
              <h4 className="mt-2 text-[19px] font-semibold leading-snug">
                {slide.title || "今天从一小节开始"}
              </h4>
              <p className="mt-1 min-h-[34px] text-[11px] leading-relaxed text-white/70">
                {slide.detail || home.focus || "跟着搭子一步一步来，不急着一次练完。"}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={askBuddy}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-medium text-white transition-transform active:scale-[0.98]"
                  style={{ background: accent }}
                >
                  <Wand2 className="h-3 w-3" /> 让搭子讲这一节
                </button>
                {slide.checkItem && (
                  <button
                    type="button"
                    onClick={toggleCurrentCheck}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 text-[11px] transition-colors ${
                      checkedSet.has(slide.checkItem)
                        ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-200"
                        : "border-white/20 text-white/75 hover:border-white/40"
                    }`}
                  >
                    <Check className="h-3 w-3" /> {checkedSet.has(slide.checkItem) ? "已完成" : "完成这一项"}
                  </button>
                )}
              </div>

              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: accent }}
                  animate={{ width: `${((safeIndex + 1) / Math.max(1, slides.length)) * 100}%` }}
                  transition={{ duration: 0.4 }}
                />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            {slides.map((item, i) => (
              <button
                key={item.id || i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`第 ${i + 1} 节：${item.title}`}
                className={`h-1.5 shrink-0 rounded-full transition-all ${i === safeIndex ? "w-5" : "w-1.5 bg-stone-200"}`}
                style={i === safeIndex ? { background: accent } : undefined}
              />
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => goTo(safeIndex - 1)}
              aria-label="上一节"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              disabled={slides.length <= 1}
              aria-label={playing ? "暂停自动播放" : "自动播放课节"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform active:scale-95 disabled:opacity-40"
              style={{ background: accent }}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => goTo(safeIndex + 1)}
              aria-label="下一节"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? "关闭声音" : "打开声音"}
              className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition-colors hover:text-stone-600"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {quickActions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quickActions.map((action) => (
              <button
                key={`${action.label}-${action.prompt}`}
                type="button"
                onClick={() => runQuickAction(action)}
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
              >
                {action.label}
              </button>
            ))}
          </div>
        )}

        {checklist.length > 0 && (
          <div className="mt-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="flex items-center justify-between text-[9px] text-stone-400">
              <span>今日清单</span>
              <span>{doneCount}/{checklist.length}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {checklist.map((item) => {
                const done = checkedSet.has(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onToggleCheck?.(item, !done)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] transition-colors ${
                      done
                        ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                        : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                    }`}
                  >
                    {done && <Check className="h-2.5 w-2.5" />}
                    <span className={done ? "line-through" : ""}>{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">
          课节会自动切换，也可以点上一节 / 下一节；音符只在你的设备上播放。
        </p>
      </div>
    </section>
  );
}
