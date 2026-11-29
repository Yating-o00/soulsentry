import test from "node:test";
import assert from "node:assert/strict";
import {
  computeLedgerTotals,
  normalizeLedgerDraft,
  parseMoney,
} from "./ledgerVision.js";

function currentYear() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4);
}

test("金额解析保留小数并去掉货币符号/千分位", () => {
  assert.equal(parseMoney(12.5), 12.5);
  assert.equal(parseMoney("¥1,234.50"), 1234.5);
  assert.equal(parseMoney("12元5角"), 12.5);
  assert.equal(parseMoney("12元5角3分"), 12.53);
  assert.equal(parseMoney("12元5分"), 12.05);
  assert.equal(parseMoney("5角"), 0.5);
  assert.equal(parseMoney("3分"), 0.03);
  assert.equal(parseMoney("  88.00 块 "), 88);
  assert.equal(parseMoney("看不清"), null);
  assert.equal(parseMoney(""), null);
});

test("纸面账单归一化：排除合计行、识别收支方向、保留待核对条目", () => {
  const draft = {
    extracted_text: "11/28 早饭 12.5\n工资 10000\n打车 看不清\n合计 10012.5",
    document: { title: "11月账单", date: "", currency: "CNY" },
    entries: [
      { line: 1, date: "11/28", item: "早饭", category: "餐饮", amount: "12.5元", type: "expense" },
      { line: 2, item: "工资", amount: "10,000", type: "income" },
      { line: 3, item: "打车", amount: "看不清", type: "expense", needs_review: true },
      { line: 4, item: "合计", amount: "10012.5" },
    ],
    declared: { total_expense: 12.5, total_income: 10000, balance: 9987.5 },
    confidence: 0.92,
  };
  const result = normalizeLedgerDraft(draft, { source: "vision", sourceImage: "/uploads/receipt.jpg" });
  assert.equal(result.entries.length, 3);
  assert.equal(result.entries[0].date, `${currentYear()}-11-28`);
  assert.equal(result.entries[0].amount, 12.5);
  assert.equal(result.entries[1].type, "income");
  assert.equal(result.entries[1].category, "收入");
  assert.equal(result.entries[2].amount, 0);
  assert.equal(result.entries[2].needs_review, true);
  assert.deepEqual(result.totals, { expense: 12.5, income: 10000, balance: 9987.5 });
  assert.equal(result.source_image, "/uploads/receipt.jpg");
  assert.equal(result.entries.some((entry) => entry.item === "合计"), false);
  assert.ok(result.warnings.some((warning) => /1 笔/.test(warning)));
});

test("图片合计与明细合计不一致时给出核对提醒", () => {
  const result = normalizeLedgerDraft({
    entries: [
      { item: "午饭", amount: 20, type: "expense" },
      { item: "咖啡", amount: 10, type: "expense" },
    ],
    declared: { total_expense: 40, total_income: 0, balance: -40 },
    confidence: 0.95,
  });
  assert.equal(result.totals.expense, 30);
  assert.ok(result.warnings.some((warning) => /支出合计/.test(warning)));
  assert.ok(result.warnings.some((warning) => /结余/.test(warning)));
});

test("正向的「合计一致」说明不会当作告警", () => {
  const result = normalizeLedgerDraft({
    entries: [{ item: "早饭", amount: 10, type: "expense" }],
    declared: { total_expense: 10 },
    warnings: ["合计支出 10 与明细支出合计 10.00 一致", "日期只写了月日，按当前年份补全"],
    confidence: 0.95,
  });
  assert.equal(result.warnings.some((warning) => /一致/.test(warning)), false);
  assert.equal(result.warnings.some((warning) => /日期/.test(warning)), true);
});

test("没有明细时不编造账单，并返回重拍提示", () => {
  const result = normalizeLedgerDraft({ entries: [], warnings: ["照片模糊"], confidence: 0.2 });
  assert.deepEqual(result.entries, []);
  assert.deepEqual(result.totals, { expense: 0, income: 0, balance: 0 });
  assert.ok(result.warnings.some((warning) => /没有识别到/.test(warning)));
  assert.equal(result.needs_review, true);
});

test("收入/支出方向可由符号和文字推断，合计由服务端重算", () => {
  const entries = [
    { item: "退款", amount: "+20", type: "" },
    { item: "早餐", amount: "-8.5", type: "" },
  ];
  const result = normalizeLedgerDraft({ entries, confidence: 0.9 });
  assert.equal(result.entries[0].type, "income");
  assert.equal(result.entries[0].amount, 20);
  assert.equal(result.entries[1].type, "expense");
  assert.equal(result.entries[1].amount, 8.5);
  assert.deepEqual(computeLedgerTotals(result.entries), { expense: 8.5, income: 20, balance: 11.5 });
});
