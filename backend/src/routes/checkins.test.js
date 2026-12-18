import test from "node:test";
import assert from "node:assert/strict";
import { buildCheckinCollabMessage } from "./checkins.js";

test("打卡同步到协同的消息带上成员、今日进度和附言", () => {
  const message = buildCheckinCollabMessage({
    actor: "小林",
    task: { title: "论文搭子每日打卡" },
    note: "  今天  把第三章的方法写完了 ",
    total: 12,
  });
  assert.match(message, /小林/);
  assert.match(message, /论文搭子每日打卡/);
  assert.match(message, /第三章的方法写完了/);
  assert.match(message, /累计 12 次/);
  assert.doesNotMatch(message, /  /);
});

test("打卡同步消息不泄露照片，也没有附言时保持简洁", () => {
  const message = buildCheckinCollabMessage({
    actor: "",
    task: { title: "跑步打卡" },
    note: "",
    total: 1,
  });
  assert.match(message, /成员/);
  assert.match(message, /跑步打卡/);
  assert.match(message, /累计 1 次/);
  assert.doesNotMatch(message, /undefined/);
});
