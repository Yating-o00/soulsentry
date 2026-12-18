import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { buddiesRouter } from "./buddies.js";

const READING_PATHS = [
  "/reading/excerpt/extract",
  "/reading/excerpt/respond",
  "/reading/thought/respond",
  "/reading/notes/review",
  "/reading/book-profile",
];

test("阅读工作台接口注册在 /api/buddies/reading/* 下，与前端调用路径一致", () => {
  const paths = new Set(
    buddiesRouter.stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route.path)
  );
  for (const path of READING_PATHS) {
    assert.equal(paths.has(path), true, `缺少阅读工作台路由 ${path}`);
  }
});

test("阅读工作台接口路径能命中后端路由（未登录返回 401，而不是 404）", async (t) => {
  const app = express();
  app.use(express.json());
  app.use("/api/buddies", buddiesRouter);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const path of READING_PATHS) {
    const response = await fetch(`${base}/api/buddies${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(response.status, 401, `${path} 应命中路由并进入鉴权，而不是 404`);
  }
});
