// 内置钢琴示范曲库：用户说「给我《欢乐颂》的弹奏动画」时，
// 直接返回可播放的琴键动画数据，不依赖外部 MIDI 服务。
// 曲目均为公有领域/传统曲目，只保留单音旋律，够教学示范用。

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteNameFromMidi(midi) {
  const value = Number(midi);
  if (!Number.isFinite(value)) return "";
  return `${NOTE_NAMES[((value % 12) + 12) % 12]}${Math.floor(value / 12) - 1}`;
}

export function midiFromNoteName(value) {
  const match = /^([A-G])(#|b)?(-?\d+)$/.exec(String(value || "").trim());
  if (!match) return null;
  const letter = match[1];
  const accidental = match[2] || "";
  const octave = Number(match[3]);
  let pc = NOTE_PC[letter];
  if (accidental === "#") pc += 1;
  if (accidental === "b") pc -= 1;
  return (octave + 1) * 12 + pc;
}

function sequence(songId, list) {
  let beat = 0;
  const notes = [];
  for (const entry of list) {
    const [name, duration = 1] = entry;
    const midi = midiFromNoteName(name);
    if (midi == null) continue;
    notes.push({
      id: `${songId}-${notes.length}`,
      midi,
      start: beat,
      duration: Math.max(0.25, Number(duration) || 1),
    });
    beat += Math.max(0.25, Number(duration) || 1);
  }
  return notes;
}

const ODE_TO_JOY = [
  ["E4", 1], ["E4", 1], ["F4", 1], ["G4", 1],
  ["G4", 1], ["F4", 1], ["E4", 1], ["D4", 1],
  ["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1],
  ["E4", 1.5], ["D4", 0.5], ["D4", 2],
  ["E4", 1], ["E4", 1], ["F4", 1], ["G4", 1],
  ["G4", 1], ["F4", 1], ["E4", 1], ["D4", 1],
  ["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1],
  ["D4", 1.5], ["C4", 0.5], ["C4", 2],
];

const TWINKLE = [
  ["C4", 1], ["C4", 1], ["G4", 1], ["G4", 1], ["A4", 1], ["A4", 1], ["G4", 2],
  ["F4", 1], ["F4", 1], ["E4", 1], ["E4", 1], ["D4", 1], ["D4", 1], ["C4", 2],
  ["G4", 1], ["G4", 1], ["F4", 1], ["F4", 1], ["E4", 1], ["E4", 1], ["D4", 2],
  ["G4", 1], ["G4", 1], ["F4", 1], ["F4", 1], ["E4", 1], ["E4", 1], ["D4", 2],
  ["C4", 1], ["C4", 1], ["G4", 1], ["G4", 1], ["A4", 1], ["A4", 1], ["G4", 2],
  ["F4", 1], ["F4", 1], ["E4", 1], ["E4", 1], ["D4", 1], ["D4", 1], ["C4", 2],
];

const HAPPY_BIRTHDAY = [
  ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["C5", 1], ["B4", 2],
  ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["D5", 1], ["C5", 2],
  ["G4", 0.75], ["G4", 0.25], ["G5", 1], ["E5", 1], ["C5", 1], ["B4", 1], ["A4", 2],
  ["F5", 0.75], ["F5", 0.25], ["E5", 1], ["C5", 1], ["D5", 1], ["C5", 2],
];

const FRERE_JACQUES = [
  ["C4", 1], ["D4", 1], ["E4", 1], ["C4", 1],
  ["C4", 1], ["D4", 1], ["E4", 1], ["C4", 1],
  ["E4", 1], ["F4", 1], ["G4", 2],
  ["E4", 1], ["F4", 1], ["G4", 2],
  ["G4", 1], ["A4", 1], ["G4", 1], ["F4", 1], ["E4", 1], ["C4", 1],
  ["G4", 1], ["A4", 1], ["G4", 1], ["F4", 1], ["E4", 1], ["C4", 1],
  ["C4", 1], ["G3", 1], ["C4", 2],
  ["C4", 1], ["G3", 1], ["C4", 2],
];

const MARY_LAMB = [
  ["E4", 1], ["D4", 1], ["C4", 1], ["D4", 1], ["E4", 1], ["E4", 1], ["E4", 2],
  ["D4", 1], ["D4", 1], ["D4", 2],
  ["E4", 1], ["G4", 1], ["G4", 2],
  ["E4", 1], ["D4", 1], ["C4", 1], ["D4", 1], ["E4", 1], ["E4", 1], ["E4", 1], ["E4", 1],
  ["D4", 1], ["D4", 1], ["E4", 1], ["D4", 1], ["C4", 4],
];

export const PIANO_SONGS = [
  {
    id: "ode-to-joy",
    title: "欢乐颂",
    composer: "贝多芬",
    bpm: 96,
    aliases: ["欢乐颂", "欢乐颂歌", "ode to joy", "ode"],
    notes: sequence("ode-to-joy", ODE_TO_JOY),
  },
  {
    id: "twinkle",
    title: "小星星",
    composer: "传统儿歌",
    bpm: 108,
    aliases: ["小星星", "一闪一闪亮晶晶", "twinkle twinkle little star", "twinkle"],
    notes: sequence("twinkle", TWINKLE),
  },
  {
    id: "happy-birthday",
    title: "生日快乐",
    composer: "传统歌曲",
    bpm: 100,
    aliases: ["生日快乐", "生日快乐歌", "happy birthday"],
    notes: sequence("happy-birthday", HAPPY_BIRTHDAY),
  },
  {
    id: "frere-jacques",
    title: "两只老虎",
    composer: "传统儿歌",
    bpm: 112,
    aliases: ["两只老虎", "法国号", "frere jacques", "frère jacques", "are you sleeping", "brother john"],
    notes: sequence("frere-jacques", FRERE_JACQUES),
  },
  {
    id: "mary-lamb",
    title: "玛丽有只小羊羔",
    composer: "传统儿歌",
    bpm: 104,
    aliases: ["玛丽有只小羊羔", "玛丽的小羊羔", "mary had a little lamb"],
    notes: sequence("mary-lamb", MARY_LAMB),
  },
];

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[《》「」“”"'’\s·,，。.、!！?？:：;；\-—_()（）]/g, "");
}

export function findPianoSong(query) {
  const q = normalize(query);
  if (!q) return null;
  return PIANO_SONGS.find((song) => song.aliases.some((alias) => {
    const a = normalize(alias);
    if (!a) return false;
    return q === a || (q.length >= 2 && a.includes(q)) || (a.length >= 2 && q.includes(a));
  })) || null;
}

const BRACKET_RE = /[《「“"]([^》」”"]{1,30})[》」”"]/;
const SPRING_PATTERNS = [
  /(?:弹一下|弹一首|弹奏|演奏|来一首|给我弹|想听|play|perform)\s*([^，。,.!?！？\s]{1,24})/i,
  /([^，。,.!?！？\s]{1,24})\s*的?\s*(?:钢琴)?(?:弹奏|演奏)(?:动画|演示)?/i,
];

export function extractSongTitle(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const bracket = raw.match(BRACKET_RE);
  if (bracket) return bracket[1].trim();
  for (const pattern of SPRING_PATTERNS) {
    const match = raw.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

const ANIMATION_INTENT_RE = /(弹奏|演奏|弹一下|弹一首|钢琴|piano|play|perform).{0,14}(动画|演示|弹给我|看看|视频|animation|demo|video)|(动画|演示|animation|demo|video).{0,14}(弹奏|演奏|钢琴|piano)/i;
const PERFORMANCE_ASK_RE = /(弹奏|演奏|弹一下|弹一首|来一首|弹给我|play|perform|piano)/i;

/**
 * 识别「给我《欢乐颂》的弹奏动画」这类请求。
 * @returns {{handled:boolean, reply:string, media?:object}|null}
 */
export function detectPianoAnimationRequest(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const explicitAnimation = ANIMATION_INTENT_RE.test(raw);
  const wantsPerformance = PERFORMANCE_ASK_RE.test(raw);
  const title = extractSongTitle(raw);
  const song = findPianoSong(title) || findPianoSong(raw);
  if (!song && !explicitAnimation) return null;
  if (!song) {
    const list = PIANO_SONGS.slice(0, 5).map((item) => `《${item.title}》`).join("");
    return {
      handled: true,
      reply: `这首曲子我还没有内置琴谱。现在可以弹：${list}。换一首试试？`,
    };
  }
  if (!explicitAnimation && !wantsPerformance) return null;
  return {
    handled: true,
    reply: `好，这是《${song.title}》的钢琴弹奏动画。亮起的琴键就是正在弹的音，可以跟着一起练。`,
    media: {
      type: "piano",
      song: {
        id: song.id,
        title: song.title,
        composer: song.composer,
        bpm: song.bpm,
      },
      notes: song.notes,
    },
  };
}
