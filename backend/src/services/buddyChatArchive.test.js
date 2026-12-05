import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import {
  appendReadingChatArchive,
  chatArchiveBookKey,
  loadReadingChatArchive,
} from "./buddyChatArchive.js";

function installMemoryRows(t) {
  const rows = [];
  // Prisma delegate 的方法在原型上，own property 是 undefined；
  // node:test 的 mock.method 读不到，这里直接替换并在测试结束后还原。
  const original = {
    findMany: prisma.buddyMaterial.findMany,
    create: prisma.buddyMaterial.create,
    update: prisma.buddyMaterial.update,
  };
  t.after(() => {
    delete prisma.buddyMaterial.findMany;
    delete prisma.buddyMaterial.create;
    delete prisma.buddyMaterial.update;
    prisma.buddyMaterial.findMany = original.findMany;
    prisma.buddyMaterial.create = original.create;
    prisma.buddyMaterial.update = original.update;
  });
  prisma.buddyMaterial.findMany = async ({ where }) => (
    rows.filter((row) => (
      (!where?.userId || row.userId === where.userId)
      && (!where?.buddyId || row.buddyId === where.buddyId)
      && (!where?.fileType || row.fileType === where.fileType)
    ))
  );
  prisma.buddyMaterial.create = async ({ data }) => {
    const row = { id: `row_${rows.length + 1}`, createdAt: new Date(), ...data };
    rows.push(row);
    return row;
  };
  prisma.buddyMaterial.update = async ({ where, data }) => {
    const row = rows.find((item) => item.id === where.id);
    Object.assign(row, data);
    return row;
  };
  return rows;
}

test("书名的存档键稳定且可区分不同书", () => {
  assert.equal(chatArchiveBookKey("人类简史"), chatArchiveBookKey("人类简史"));
  assert.notEqual(chatArchiveBookKey("人类简史"), chatArchiveBookKey("原则"));
  assert.ok(chatArchiveBookKey("a/b").includes("%2F"));
});

test("在读对话会按书追加、去重并完整读回", async (t) => {
  installMemoryRows(t);
  const first = await appendReadingChatArchive({
    userId: "u1",
    buddyId: "reading",
    book: "人类简史",
    messages: [
      { role: "user", content: "我觉得认知革命这一段很有意思", at: "2026-12-05T08:00:00.000Z" },
      { role: "buddy", content: "是哪个细节让你觉得有意思？", at: "2026-12-05T08:00:01.000Z" },
    ],
  });
  assert.equal(first.added, 2);

  const duplicate = await appendReadingChatArchive({
    userId: "u1",
    buddyId: "reading",
    book: "人类简史",
    messages: [
      { role: "user", content: "我觉得认知革命这一段很有意思", at: "2026-12-05T08:00:00.000Z" },
    ],
  });
  assert.equal(duplicate.added, 0);

  const secondBook = await appendReadingChatArchive({
    userId: "u1",
    buddyId: "reading",
    book: "原则",
    messages: [
      { role: "user", content: "原则这本书的痛点是什么", at: "2026-12-05T09:00:00.000Z" },
    ],
  });
  assert.equal(secondBook.added, 1);

  const firstArchive = await loadReadingChatArchive({ userId: "u1", buddyId: "reading", book: "人类简史" });
  assert.equal(firstArchive.total, 2);
  assert.equal(firstArchive.messages[0].role, "user");
  assert.equal(firstArchive.messages[1].content, "是哪个细节让你觉得有意思？");

  const secondArchive = await loadReadingChatArchive({ userId: "u1", buddyId: "reading", book: "原则" });
  assert.equal(secondArchive.total, 1);
  assert.equal(secondArchive.messages[0].content, "原则这本书的痛点是什么");
});
