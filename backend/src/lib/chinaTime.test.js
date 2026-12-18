import test from "node:test";
import assert from "node:assert/strict";
import { chinaAnchors, chinaDate, chinaDayRange, chinaParts, chinaTime, chinaTimePromptContext, withChinaTimeContext, CHINA_TIME_CONTEXT_MARKER } from "./chinaTime.js";

test("北京时间解析不受服务器时区影响：UTC 16:30 已经是北京次日", () => {
  const instant = new Date("2026-12-13T16:30:00Z");
  const p = chinaParts(instant);
  assert.equal(p.date, "2026-12-14");
  assert.equal(p.time, "00:30");
  assert.equal(p.weekday, "周一");
  assert.equal(chinaDate(instant), "2026-12-14");
  assert.equal(chinaTime(instant), "00:30");
  assert.equal(chinaDate(instant, -1), "2026-12-13");
});

test("相对日期锚点：本周/下周/下月都正确", () => {
  const anchors = chinaAnchors(new Date("2026-12-14T09:00:00Z"));
  assert.equal(anchors.today, "2026-12-14");
  assert.equal(anchors.tomorrow, "2026-12-15");
  assert.equal(anchors.thisWeek["周一"], "2026-12-14");
  assert.equal(anchors.thisWeek["周日"], "2026-12-20");
  assert.equal(anchors.nextWeek["周一"], "2026-12-21");
  assert.equal(anchors.nextMonthFirst["周五"], "2027-01-01");
  assert.equal(anchors.nextMonthFirst["周一"], "2027-01-04");
  assert.equal(anchors.nextMonthEnd, "2027-01-31");
});

test("日期区间按北京时间零点切分", () => {
  const [start, end] = chinaDayRange("2026-12-14");
  assert.equal(start.toISOString(), "2026-12-13T16:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-14T16:00:00.000Z");
});

test("模型时间上下文注入到 system，且不会重复", () => {
  const fixed = new Date("2026-12-14T09:00:00Z");
  const messages = [{ role: "system", content: "系统提示" }, { role: "user", content: "明天提醒我" }];
  const once = withChinaTimeContext(messages, fixed);
  assert.equal(once.length, 2);
  assert.match(once[0].content, /系统提示/);
  assert.match(once[0].content, /2026-12-14 周一 17:00/);
  assert.match(once[0].content, /明天=2026-12-15/);
  assert.ok(once[0].content.includes(CHINA_TIME_CONTEXT_MARKER));
  assert.equal(once[1].role, "user");

  const twice = withChinaTimeContext(once, fixed);
  assert.equal(twice[0].content.split(CHINA_TIME_CONTEXT_MARKER).length, 2);

  const noSystem = withChinaTimeContext([{ role: "user", content: "今天" }], fixed);
  assert.equal(noSystem[0].role, "system");
  assert.equal(noSystem[1].content, "今天");
  assert.ok(chinaTimePromptContext(fixed).includes("本周：周一=2026-12-14"));
});
