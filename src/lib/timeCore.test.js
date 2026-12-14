import test from "node:test";
import assert from "node:assert/strict";
import { getTimeContextForAI, parseAsShanghai, parseHybridTime, shanghaiTodayKey, shanghaiWeekStartKey, toShanghaiDateStr, toShanghaiDateTimeLocal, toShanghaiTimeStr } from "./timeCore.js";

test("北京时间日期与 UTC 边界：UTC 16:30 已是北京次日", () => {
  const instant = new Date("2026-12-13T16:30:00Z");
  assert.equal(toShanghaiDateStr(instant), "2026-12-14");
  assert.equal(toShanghaiTimeStr(instant), "00:30");
  assert.equal(shanghaiTodayKey(instant), "2026-12-14");
  assert.equal(toShanghaiDateTimeLocal(instant), "2026-12-14T00:30");
});

test("时间锚点：周一当天和本周/下周/下月日期都正确", () => {
  const ctx = getTimeContextForAI(new Date("2026-12-14T09:00:00Z"));
  assert.equal(ctx.today_date, "2026-12-14");
  assert.equal(ctx.current_time, "17:00");
  assert.equal(ctx.anchors["明天"], "2026-12-15");
  assert.equal(ctx.anchors["一周后"], "2026-12-21");
  assert.deepEqual(ctx.anchors["本周"], {
    周一: "2026-12-14",
    周二: "2026-12-15",
    周三: "2026-12-16",
    周四: "2026-12-17",
    周五: "2026-12-18",
    周六: "2026-12-19",
    周日: "2026-12-20",
  });
  assert.deepEqual(ctx.anchors["下周"], {
    周一: "2026-12-21",
    周二: "2026-12-22",
    周三: "2026-12-23",
    周四: "2026-12-24",
    周五: "2026-12-25",
    周六: "2026-12-26",
    周日: "2026-12-27",
  });
  assert.equal(ctx.anchors["下个月第一个"]["周一"], "2027-01-04");
  assert.equal(ctx.anchors["下个月第一个"]["周五"], "2027-01-01");
  assert.equal(ctx.anchors["下月月底"], "2027-01-31");
  assert.match(ctx.promptSnippet, /北京时间 ISO: 2026-12-14T17:00:00\+08:00/);
  assert.doesNotMatch(ctx.promptSnippet, /2025-04-22/);
});

test("周二查看锚点时本周一是昨天、下周一是 6 天后", () => {
  const ctx = getTimeContextForAI(new Date("2026-12-15T02:00:00Z"));
  assert.equal(ctx.today_date, "2026-12-15");
  assert.equal(ctx.anchors["本周"]["周一"], "2026-12-14");
  assert.equal(ctx.anchors["本周"]["周日"], "2026-12-20");
  assert.equal(ctx.anchors["下周"]["周一"], "2026-12-21");
});

test("相对星期解析：本周/下周/周末不再偏移", () => {
  const monday = new Date("2026-12-14T09:00:00Z");
  const origNow = Date.now;
  Date.now = () => monday.getTime();
  try {
    const iso = (text) => {
      const parsed = parseHybridTime(text);
      const date = parseAsShanghai(parsed);
      return `${toShanghaiDateStr(date)} ${toShanghaiTimeStr(date)}`;
    };
    assert.equal(iso("本周二下午3点"), "2026-12-15 15:00");
    assert.equal(iso("下周一上午9点"), "2026-12-21 09:00");
    assert.equal(iso("这周末"), "2026-12-19 09:00");
    assert.equal(iso("下周末"), "2026-12-26 09:00");
  } finally {
    Date.now = origNow;
  }
});

test("自然周起始按周一起算", () => {
  assert.equal(shanghaiWeekStartKey(new Date("2026-12-14T09:00:00Z")), "2026-12-14");
  assert.equal(shanghaiWeekStartKey(new Date("2026-12-20T09:00:00Z")), "2026-12-14");
  assert.equal(shanghaiWeekStartKey(new Date("2026-12-13T16:30:00Z")), "2026-12-14");
});
