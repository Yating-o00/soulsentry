import test from "node:test";
import assert from "node:assert/strict";
import {
  detectPianoAnimationRequest,
  extractSongTitle,
  findPianoSong,
  midiFromNoteName,
  PIANO_SONGS,
} from "./pianoSongs.js";

test("音名转 MIDI，钢琴动画能按音高对齐琴键", () => {
  assert.equal(midiFromNoteName("C4"), 60);
  assert.equal(midiFromNoteName("A4"), 69);
  assert.equal(midiFromNoteName("C5"), 72);
  assert.equal(midiFromNoteName("G3"), 55);
  assert.equal(midiFromNoteName("bad"), null);
});

test("《欢乐颂》等内置曲目可以被别名找到", () => {
  assert.equal(findPianoSong("欢乐颂")?.id, "ode-to-joy");
  assert.equal(findPianoSong("Ode to Joy")?.id, "ode-to-joy");
  assert.equal(findPianoSong("一闪一闪亮晶晶")?.id, "twinkle");
  assert.ok(PIANO_SONGS.every((song) => song.notes.length > 0));
});

test("从「给我《欢乐颂》的弹奏动画」里取出曲名并返回钢琴动画数据", () => {
  assert.equal(extractSongTitle("给我《欢乐颂》的弹奏动画"), "欢乐颂");
  const result = detectPianoAnimationRequest("给我《欢乐颂》的弹奏动画");
  assert.equal(result?.handled, true);
  assert.equal(result?.media?.type, "piano");
  assert.equal(result.media.song.title, "欢乐颂");
  assert.ok(result.media.notes.length > 10);
});

test("没有内置琴谱时给出现有曲目，不假装会弹", () => {
  const result = detectPianoAnimationRequest("给我《不存在的曲子》的弹奏动画");
  assert.equal(result?.handled, true);
  assert.match(result.reply, /没有内置琴谱/);
  assert.match(result.reply, /欢乐颂/);
  assert.equal(result.media, undefined);
});

test("普通聊天不会被钢琴动画拦截", () => {
  assert.equal(detectPianoAnimationRequest("今天练琴有点累，怎么坚持？"), null);
  assert.equal(detectPianoAnimationRequest("怎么弹好和弦？"), null);
});
