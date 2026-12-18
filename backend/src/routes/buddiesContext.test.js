import test from "node:test";
import assert from "node:assert/strict";
import { summarizeFeatureOutputs, summarizeModuleData } from "./buddies.js";

test("今日聊天能读到自定义清单/追踪/笔记模块的数据", () => {
  const profile = {
    layout: {
      modules: [
        { id: "cap_checklist", label: "行前清单" },
        { id: "cap_tracker", label: "预算" },
        { id: "cap_notes", label: "复盘" },
      ],
    },
    state: {
      module_data: {
        cap_checklist: {
          items: [
            { id: "1", text: "订机票", done: true },
            { id: "2", text: "订酒店", done: false },
          ],
        },
        cap_tracker: {
          entries: [
            { id: "1", value: 300, note: "交通" },
            { id: "2", value: 500, note: "住宿" },
          ],
        },
        cap_notes: {
          entries: [{ id: "1", text: "这次行程节奏刚好" }],
        },
      },
    },
  };
  const lines = summarizeModuleData(profile);
  assert.ok(lines.some((line) => line.includes("行前清单") && line.includes("已完成 1/2") && line.includes("订酒店")));
  assert.ok(lines.some((line) => line.includes("预算") && line.includes("最近 500")));
  assert.ok(lines.some((line) => line.includes("复盘") && line.includes("节奏刚好")));
});

test("今日聊天能读到智能功能最近产出的结果", () => {
  const profile = {
    layout: { modules: [{ id: "ft_case", label: "案例检索" }] },
    state: {
      feature_threads: {
        ft_case: [
          { role: "user", content: "查劳动合同违法解除" },
          { role: "assistant", content: "找到 3 个相关案例", artifact: { title: "劳动合同案例" } },
        ],
      },
    },
  };
  const lines = summarizeFeatureOutputs(profile);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes("案例检索"));
  assert.ok(lines[0].includes("劳动合同案例"));
  assert.ok(lines[0].includes("找到 3 个相关案例"));
});
