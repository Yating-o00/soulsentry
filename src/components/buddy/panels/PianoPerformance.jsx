// 钢琴弹奏动画：乐谱按节拍从上方落到琴键，弹到的琴键亮起，
// 并用 Web Audio 在本机播放单音旋律。完全不依赖外部音频/MIDI 服务。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Music2, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { noteNameFromMidi } from "@/lib/pianoSongs";

const PX_PER_BEAT = 25;
const ROLL_HEIGHT = 150;
const HIT_LINE = ROLL_HEIGHT - 10;
const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const BLACK_AFTER_PCS = new Set([0, 2, 5, 7, 9]);

function buildKeyboard(startMidi, endMidi) {
  const whiteMidis = [];
  for (let midi = startMidi; midi <= endMidi; midi += 1) {
    if (WHITE_PCS.has(((midi % 12) + 12) % 12)) whiteMidis.push(midi);
  }
  const whiteCount = whiteMidis.length || 1;
  const whiteWidth = 100 / whiteCount;
  const blackWidth = whiteWidth * 0.62;
  const whites = whiteMidis.map((midi, index) => ({
    midi,
    leftPct: index * whiteWidth,
    widthPct: whiteWidth,
  }));
  const blacks = [];
  whiteMidis.forEach((midi, index) => {
    const pc = ((midi % 12) + 12) % 12;
    if (BLACK_AFTER_PCS.has(pc) && midi + 1 <= endMidi && index + 1 < whiteCount) {
      blacks.push({
        midi: midi + 1,
        leftPct: (index + 1) * whiteWidth - blackWidth / 2,
        widthPct: blackWidth,
      });
    }
  });
  return { whites, blacks, whiteCount };
}

function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function PianoPerformance({ media, tint }) {
  const song = media?.song && typeof media.song === "object" ? media.song : {};
  const accent = tint?.[2] || "#384877";
  const bpm = Number(song.bpm) || 100;
  const beatMs = 60000 / bpm;
  const notes = useMemo(
    () => (Array.isArray(media?.notes) ? media.notes : [])
      .filter((note) => Number.isFinite(Number(note?.midi)) && Number.isFinite(Number(note?.start)) && Number.isFinite(Number(note?.duration)))
      .map((note, index) => ({
        midi: Number(note.midi),
        start: Math.max(0, Number(note.start)),
        duration: Math.max(0.25, Number(note.duration)),
        key: String(note.id || `${note.midi}-${note.start}-${index}`),
      })),
    [media?.notes]
  );
  const sortedNotes = useMemo(
    () => [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi),
    [notes]
  );
  const totalBeats = useMemo(
    () => sortedNotes.reduce((max, note) => Math.max(max, note.start + note.duration), 0),
    [sortedNotes]
  );
  const { startMidi, endMidi } = useMemo(() => {
    if (sortedNotes.length === 0) return { startMidi: 60, endMidi: 83 };
    const minMidi = Math.min(...sortedNotes.map((note) => note.midi));
    const maxMidi = Math.max(...sortedNotes.map((note) => note.midi));
    const start = Math.floor(minMidi / 12) * 12;
    const octaves = Math.max(2, Math.ceil((maxMidi - start + 1) / 12));
    return { startMidi: start, endMidi: start + octaves * 12 - 1 };
  }, [sortedNotes]);
  const keyboard = useMemo(() => buildKeyboard(startMidi, endMidi), [startMidi, endMidi]);
  const keyGeometry = useMemo(() => {
    const map = new Map();
    keyboard.whites.forEach((key) => map.set(key.midi, key));
    keyboard.blacks.forEach((key) => map.set(key.midi, key));
    return map;
  }, [keyboard]);

  const [playing, setPlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const audioRef = useRef(null);
  const rafRef = useRef(0);
  const lastFrameRef = useRef(0);
  const startTimeRef = useRef(0);
  const startBeatRef = useRef(0);
  const lastBeatRef = useRef(0);
  const playedRef = useRef(new Set());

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

  const playTone = useCallback((note) => {
    if (!soundOn) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const duration = Math.max(0.18, Math.min(1.6, (note.duration * beatMs) / 1000 * 0.95));
      oscillator.type = "triangle";
      oscillator.frequency.value = 440 * (2 ** ((note.midi - 69) / 12));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch (_error) {
      // 音频失败不影响动画
    }
  }, [beatMs, ensureAudio, soundOn]);

  useEffect(() => {
    setPlaying(false);
    setCurrentBeat(0);
    playedRef.current = new Set();
    cancelAnimationFrame(rafRef.current);
  }, [song.id]);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    try {
      audioRef.current?.close?.();
    } catch (_error) {
      // 忽略音频上下文回收错误
    }
    audioRef.current = null;
  }, []);

  useEffect(() => {
    if (!playing || sortedNotes.length === 0) return undefined;
    const tick = (now) => {
      if (now - lastFrameRef.current < 32) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      lastFrameRef.current = now;
      const beat = startBeatRef.current + (now - startTimeRef.current) / beatMs;
      if (beat >= totalBeats + 0.5) {
        setCurrentBeat(totalBeats);
        setPlaying(false);
        return;
      }
      const previous = lastBeatRef.current;
      for (const note of sortedNotes) {
        if (note.start > beat) break;
        if (playedRef.current.has(note.key)) continue;
        if (note.start > previous - 0.06) {
          if (beat - note.start <= 0.75) playTone(note);
          playedRef.current.add(note.key);
        } else if (beat - note.start > 0.75) {
          playedRef.current.add(note.key);
        }
      }
      lastBeatRef.current = beat;
      setCurrentBeat(beat);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, sortedNotes, beatMs, totalBeats, playTone]);

  const startFrom = useCallback((beat) => {
    ensureAudio();
    const safe = Math.max(0, Math.min(totalBeats, Number(beat) || 0));
    startBeatRef.current = safe;
    lastBeatRef.current = safe;
    startTimeRef.current = performance.now();
    lastFrameRef.current = 0;
    playedRef.current = new Set(sortedNotes.filter((note) => note.start < safe - 0.05).map((note) => note.key));
    setCurrentBeat(safe);
    setPlaying(true);
  }, [ensureAudio, sortedNotes, totalBeats]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    startFrom(currentBeat >= totalBeats - 0.05 ? 0 : currentBeat);
  };

  const replay = () => startFrom(0);

  const toggleSound = () => {
    setSoundOn((current) => {
      if (!current) ensureAudio();
      return !current;
    });
  };

  const activeNotes = useMemo(
    () => sortedNotes.filter((note) => currentBeat >= note.start - 0.01 && currentBeat < note.start + note.duration),
    [sortedNotes, currentBeat]
  );
  const activeMidis = useMemo(() => new Set(activeNotes.map((note) => note.midi)), [activeNotes]);
  const activeNoteName = activeNotes.length > 0 ? noteNameFromMidi(activeNotes[0].midi) : "";
  const progress = totalBeats > 0 ? Math.min(100, Math.round((currentBeat / totalBeats) * 100)) : 0;
  const durationLabel = formatClock((totalBeats * beatMs) / 1000);

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-2 px-3.5 pt-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[9px] tracking-widest text-stone-400">
            <Music2 className="h-3 w-3" /> 钢琴弹奏动画
          </div>
          <h3 className="mt-1 truncate text-[16px] font-semibold text-stone-900">《{song.title || "练习曲"}》</h3>
          <p className="mt-0.5 text-[10px] text-stone-500">
            {song.composer || "传统曲目"} · {bpm} BPM · {durationLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundOn ? "关闭声音" : "打开声音"}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 transition-colors hover:text-stone-600"
        >
          {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      <div className="p-3">
        <div className="overflow-hidden rounded-2xl bg-[#0a1220] p-2">
          <div className="mb-1 flex items-center justify-between text-[9px] text-white/55">
            <span>跟着亮起的琴键一起弹</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5">
              {activeNoteName ? `正在弹 ${activeNoteName}` : playing ? "准备…" : "已暂停"}
            </span>
          </div>

          <div className="relative overflow-hidden rounded-xl" style={{ height: ROLL_HEIGHT }}>
            <div className="absolute inset-x-0 z-10 h-px bg-white/30" style={{ bottom: 10 }} />
            <div
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${currentBeat * PX_PER_BEAT}px)`, willChange: "transform" }}
            >
              {sortedNotes.map((note) => {
                const geometry = keyGeometry.get(note.midi);
                if (!geometry) return null;
                const height = Math.max(10, Math.min(84, note.duration * PX_PER_BEAT * 0.9));
                const top = HIT_LINE - height - note.start * PX_PER_BEAT;
                const active = activeMidis.has(note.midi) && currentBeat >= note.start && currentBeat < note.start + note.duration;
                return (
                  <div
                    key={note.key}
                    className="absolute rounded-[3px] transition-[background-color] duration-100"
                    style={{
                      left: `${geometry.leftPct}%`,
                      width: `${geometry.widthPct}%`,
                      top,
                      height,
                      background: active ? "#fbbf24" : accent,
                      opacity: active ? 1 : 0.82,
                      boxShadow: active ? "0 0 12px rgba(251,191,36,.65)" : undefined,
                    }}
                  />
                );
              })}
            </div>
            {sortedNotes.length === 0 && (
              <div className="flex h-full items-center justify-center text-[11px] text-white/50">
                这首曲子还没有音符
              </div>
            )}
          </div>

          <div className="relative mt-1 h-24">
            <div className="flex h-full w-full">
              {keyboard.whites.map((key) => {
                const active = activeMidis.has(key.midi);
                return (
                  <div
                    key={key.midi}
                    className={`relative flex h-full flex-1 items-end justify-center rounded-b-md border border-stone-300 pb-1 transition-all ${
                      active ? "translate-y-[2px] text-white" : "bg-gradient-to-b from-white to-stone-100 text-stone-400"
                    }`}
                    style={active ? { background: accent, borderColor: accent, boxShadow: `0 0 14px ${accent}88` } : undefined}
                  >
                    {key.midi % 12 === 0 && <span className="text-[7px]">{noteNameFromMidi(key.midi)}</span>}
                  </div>
                );
              })}
            </div>
            {keyboard.blacks.map((key) => {
              const active = activeMidis.has(key.midi);
              return (
                <div
                  key={key.midi}
                  className={`absolute top-0 z-10 h-[58%] rounded-b-md border border-stone-950 transition-all ${
                    active ? "translate-y-[1px]" : "bg-stone-900"
                  }`}
                  style={{
                    left: `${key.leftPct}%`,
                    width: `${key.widthPct}%`,
                    ...(active ? { background: accent, boxShadow: `0 0 12px ${accent}` } : {}),
                  }}
                />
              );
            })}
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "暂停弹奏" : "开始弹奏"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95"
            style={{ background: accent }}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={replay}
            aria-label="从头重播"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-stone-200 text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full"
              style={{ width: `${progress}%`, background: accent, transition: "width .1s linear" }}
            />
          </div>
          <span className="shrink-0 text-[9px] tabular-nums text-stone-400">
            {formatClock((currentBeat * beatMs) / 1000)} / {durationLabel}
          </span>
        </div>

        <p className="mt-1.5 text-[9px] leading-relaxed text-stone-400">
          亮起的琴键就是正在弹的音；先听一遍，再跟着慢速练。
        </p>
      </div>
    </section>
  );
}
