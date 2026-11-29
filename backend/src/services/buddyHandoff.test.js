import test from "node:test";
import assert from "node:assert/strict";
import {
  applyHandoffToState,
  buildHandoffRecord,
  extractHandoffItems,
  listHandoffTargets,
  sanitizeHandoffSuggestion,
} from "./buddyHandoff.js";

test("只有已认领、且不是当前搭子的搭子可以作为接力目标", () => {
  const extra = {
    buddy_profiles: {
      study: { status: "active" },
      reading: { status: "active", buddy_name: "小读" },
      running: { status: "graduated" },
      custom_1: { status: "active" },
    },
    custom_buddies: {
      custom_1: { id: "custom_1", name: "厨房搭子", abilities: ["按现有食材给菜谱"] },
    },
  };
  const targets = listHandoffTargets(extra, "study");
  assert.deepEqual(targets.map((item) => item.id), ["reading", "custom_1"]);
  assert.equal(targets[0].name, "小读");
  assert.equal(targets[1].hint, "按现有食材给菜谱");
});

test("从学习计划里抽出书名并去重，保留出现顺序", () => {
  const plan = "今日学习计划：\n1. 读《人类简史》第 3 章\n2. 接着读《枪炮、病菌与钢铁》\n3. 复盘《人类简史》的笔记";
  const items = extractHandoffItems(plan, "reading");
  assert.deepEqual(items.map((item) => item.title), ["人类简史", "枪炮、病菌与钢铁"]);
});

test("没有书名号时只认明确的书单标记，不随便编书名", () => {
  const items = extractHandoffItems("今天先做题，再整理错题。", "reading");
  assert.deepEqual(items, []);
  const marked = extractHandoffItems("书单：置身事内、原则；其他先不看", "reading");
  assert.deepEqual(marked.map((item) => item.title), ["置身事内", "原则"]);
  // 书名号与「书单：」同时出现时，两边都要收进来
  const mixed = extractHandoffItems("读《人类简史》；书单：原则、置身事内", "reading");
  assert.deepEqual(mixed.map((item) => item.title), ["人类简史", "原则", "置身事内"]);
});

test("接力给读书搭子会排队进想读，重复、在读和读完的书不重复加", () => {
  const record = buildHandoffRecord({
    fromBuddyId: "study",
    fromBuddyName: "学习搭子",
    toBuddyId: "reading",
    toBuddyName: "读书搭子",
    title: "今日学习计划里的书",
    items: [{ title: "人类简史" }, { title: "枪炮、病菌与钢铁" }, { title: "原则" }],
  });
  const { state, applied } = applyHandoffToState(
    {
      current_book: "人类简史",
      shelf_want: ["原则"],
      shelf_done: [{ title: "百年孤独" }],
    },
    record,
    "reading"
  );
  assert.deepEqual(state.shelf_want, ["原则", "枪炮、病菌与钢铁"]);
  assert.equal(applied.reading_books, 1);
  assert.equal(state.inbox.length, 1);
  assert.equal(state.inbox[0].title, "今日学习计划里的书");
});

test("接力给普通搭子只写 inbox，不改动它的领域数据", () => {
  const record = buildHandoffRecord({
    fromBuddyId: "reading",
    fromBuddyName: "读书搭子",
    toBuddyId: "study",
    toBuddyName: "学习搭子",
    title: "读书时攒下的练习题",
    items: [{ title: "做第 3 章习题" }],
  });
  const { state, applied } = applyHandoffToState({ captures: [{ text: "旧记录" }] }, record, "study");
  assert.equal(state.inbox.length, 1);
  assert.equal(applied.reading_books, 0);
  assert.equal(state.captures[0].text, "旧记录");
});

test("模型提出的接力建议必须指向已认领搭子，且条目不能为空", () => {
  const targets = [{ id: "reading", name: "读书搭子" }];
  assert.equal(
    sanitizeHandoffSuggestion({ to_buddy_id: "study", items: [{ title: "人类简史" }] }, targets),
    null
  );
  assert.equal(sanitizeHandoffSuggestion({ to_buddy_id: "reading", items: [] }, targets), null);
  const ok = sanitizeHandoffSuggestion(
    { to_buddy_id: "reading", title: "书单", items: [{ title: "《人类简史》" }] },
    targets
  );
  assert.equal(ok.to_buddy_name, "读书搭子");
  assert.deepEqual(ok.items, [{ title: "人类简史" }]);
});
