import test from "node:test";
import assert from "node:assert/strict";
import { getGanzhiEntry, getGanzhiGraph, listGanzhiImagery } from "./destinyGanzhiImagery.js";

test("干支象意词典覆盖十天干、十二地支", () => {
  const list = listGanzhiImagery({});
  assert.equal(list.stems.length, 10);
  assert.equal(list.branches.length, 12);
  for (const item of [...list.stems, ...list.branches]) {
    assert.ok(item.name);
    assert.ok(item.element);
    assert.ok(item.persona);
    assert.ok(item.imagery.length > 0);
  }
});

test("单字干支、组合干支与关系图谱可用", () => {
  const zi = getGanzhiEntry("子");
  assert.equal(zi.type, "branch");
  assert.ok(zi.relations.some((item) => item.relation === "六合" && item.names.includes("丑")));
  assert.ok(zi.relations.some((item) => item.relation === "六冲" && item.names.includes("午")));
  const jiazi = getGanzhiEntry("甲子");
  assert.equal(jiazi.type, "ganzhi");
  assert.equal(jiazi.stem.name, "甲");
  assert.equal(jiazi.branch.name, "子");
  const graph = getGanzhiGraph({ center: "子" });
  assert.equal(graph.center.name, "子");
  assert.ok(graph.groups.length >= 3);
  assert.ok(graph.links.length > 0);
  assert.ok(graph.nodes.every((node) => node.id && node.name));
  const stemGraph = getGanzhiGraph({ center: "甲" });
  assert.equal(stemGraph.center.type, "stem");
  assert.ok(stemGraph.groups.some((group) => group.relation === "五合" && group.nodes.some((node) => node.name === "己")));
  assert.ok(stemGraph.nodes.every((node) => node.type === "stem"));
});
