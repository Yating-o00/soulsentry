import test from "node:test";
import assert from "node:assert/strict";
import { isLanguagePracticeBuddy, serverAsrSupports } from "./voiceLanguages.js";

test("服务端录音转写只承诺中文与英文", () => {
  assert.equal(serverAsrSupports("zh-CN"), true);
  assert.equal(serverAsrSupports("en-US"), true);
  assert.equal(serverAsrSupports("ja-JP"), false);
  assert.equal(serverAsrSupports("fr-FR"), false);
  assert.equal(serverAsrSupports("es-ES"), false);
});

test("能识别口语/语言练习搭子，避免把英语搭子按中文识别", () => {
  assert.equal(
    isLanguagePracticeBuddy({
      name: "英语口语搭子",
      abilities: ["陪我练日常英语对话", "纠正发音"],
      home: { kind: "language" },
    }),
    true
  );
  assert.equal(
    isLanguagePracticeBuddy({
      name: "日语陪练",
      capabilities: [{ key: "language_practice" }],
    }),
    true
  );
  assert.equal(
    isLanguagePracticeBuddy({
      name: "论文搭子",
      abilities: ["逐句对照文献"],
      home: { kind: "practice" },
    }),
    false
  );
});
