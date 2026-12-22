import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY_MINUTES,
  buildBuddyStudyRecord,
  buildStudyGrowthRows,
  buildStudySceneDay,
  collectUserStudyContent,
  collectUserStudyDay,
  compareStudyDay,
  findSceneBlock,
  formatSceneClock,
  isGenericStudyTask,
  localSceneReply,
  periodOfDay,
  recentSceneDateKeys,
  sanitizeCustomStudyItems,
  sceneBubbleLine,
  sceneChatContext,
  sceneOpeningLine,
  shanghaiMinutesOfDay,
} from "./studyScene.js";

const goal = { title: "雅思 7 分", task: "每天练 20 分钟口语", category: "考试" };

test("搭子的一天覆盖 24 小时且包含学习、放松和休息", () => {
  const day = buildStudySceneDay({ goal, persona: "strict", dateKey: "2026-12-19" });
  assert.equal(day.blocks[0].startMin, 0);
  assert.equal(day.blocks[day.blocks.length - 1].endMin, DAY_MINUTES);
  for (let index = 1; index < day.blocks.length; index += 1) {
    assert.equal(day.blocks[index].startMin, day.blocks[index - 1].endMin);
  }
  assert.ok(day.studyBlocks.length >= 5);
  assert.ok(day.leisureBlocks.length >= 2);
  assert.ok(day.blocks.some((block) => block.kind === "rest"));
  assert.ok(day.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.ok(day.studyBlocks.some((block) => /口语|跟读|高频词|自我介绍/.test(block.task)));
  assert.match(day.headline, /学习/);
  assert.match(day.headline, /放松/);
});

test("同一天排期稳定，换一天内容会有一点小变化", () => {
  const a = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  const b = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  assert.deepEqual(a.blocks.map((block) => `${block.label}${block.start}-${block.end}`), b.blocks.map((block) => `${block.label}${block.start}-${block.end}`));

  const next = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-20" });
  const signature = (day) => day.blocks.map((block) => `${block.label}@${block.start}-${block.end}`).join("|");
  assert.notEqual(signature(a), signature(next));
  // 每天的学习事项都具体可执行，并且会随日期轮换
  assert.ok(next.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.notDeepEqual(
    next.studyBlocks.map((block) => block.task),
    a.studyBlocks.map((block) => block.task)
  );
});

test("不同人格的搭子作息略有区别", () => {
  const strict = buildStudySceneDay({ goal, persona: "strict", dateKey: "2026-12-19" });
  const gentle = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  assert.ok(strict.blocks[0].endMin < gentle.blocks[0].endMin);
  assert.notEqual(strict.headline, gentle.headline);
});

test("按时间找到搭子当前活动、进度和下一段", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  const firstStudy = day.blocks.find((block) => block.kind === "study");
  const found = findSceneBlock(day, firstStudy.startMin);
  assert.equal(found.block.id, firstStudy.id);
  assert.equal(found.progress, 0);
  assert.ok(found.nextBlock);
  const middle = findSceneBlock(day, firstStudy.startMin + Math.floor(firstStudy.minutes / 2));
  assert.equal(middle.block.id, firstStudy.id);
  assert.ok(middle.progress > 0.3 && middle.progress < 0.7);
  assert.equal(findSceneBlock(day, 0).block.kind, "rest");
  assert.equal(findSceneBlock(day, DAY_MINUTES + 5).block.kind, "rest");
  assert.equal(formatSceneClock(DAY_MINUTES), "24:00");
});

test("搭子记录只统计已经完成的时段，整天记录可回看", () => {
  const day = buildStudySceneDay({ goal, persona: "buddy", dateKey: "2026-12-19" });
  const firstStudy = day.blocks.find((block) => block.kind === "study");
  const before = buildBuddyStudyRecord(day, { nowMinutes: firstStudy.startMin });
  assert.equal(before.studyCount, 0);
  assert.match(before.summary, /还没开始/);

  const afterOne = buildBuddyStudyRecord(day, { nowMinutes: firstStudy.endMin });
  assert.equal(afterOne.studyCount, 1);
  assert.equal(afterOne.studyMinutesDone, firstStudy.minutes);
  assert.ok(afterOne.notes[0].detail.includes(firstStudy.task));

  const full = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.equal(full.studyCount, day.studyBlocks.length);
  assert.equal(full.studyMinutesDone, day.studyMinutes);
  assert.ok(full.leisureCount >= 2);
});

test("用户当天记录汇总打卡、对话、计划任务和番茄钟", () => {
  const userDay = collectUserStudyDay({
    state: {
      study_journal: [
        { id: "j1", date: "2026-12-19", goal: "雅思 7 分", mode: "一句话", text: "练完了一段口语", at: "2026-12-19T10:00:00.000Z" },
        { id: "j2", date: "2026-12-18", goal: "雅思 7 分", mode: "一句话", text: "昨天的", at: "2026-12-18T10:00:00.000Z" },
      ],
      captures: [
        { id: "c1", day: "2026-12-19", kind: "study_log", topic: "口语", text: "跟读三句", at: "2026-12-19T11:00:00.000Z" },
      ],
      study_plan: {
        tasks: [
          { id: "t1", title: "练口语", date: "2026-12-19", status: "done", checkinAt: "2026-12-19T12:00:00.000Z" },
          { id: "t2", title: "背单词", date: "2026-12-19", status: "pending" },
        ],
      },
      study_focus_sessions: [
        { id: "f1", date: "2026-12-19", minutes: 25, endedAt: "2026-12-19T13:00:00.000Z" },
      ],
    },
    goal,
    dateKey: "2026-12-19",
    today: "2026-12-19",
  });
  assert.equal(userDay.count, 4);
  assert.equal(userDay.focusMinutes, 25);
  assert.equal(userDay.doneTasks, 1);
  assert.ok(userDay.items.some((item) => item.mode === "对话" && item.text.includes("跟读三句")));
  assert.match(userDay.summary, /4 条记录/);
  assert.match(userDay.summary, /专注 25 分钟/);
});

test("对照文案会同时提到双方的真实进度并鼓励一起加油", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  const buddyRecord = buildBuddyStudyRecord(day, { nowMinutes: null });
  const userDay = {
    dateKey: "2026-12-19",
    count: 2,
    items: [{ mode: "一句话", text: "练完口语" }],
    summary: "留下 2 条记录",
  };
  const together = compareStudyDay({ day, buddyRecord, userDay, persona: "gentle" });
  assert.equal(together.mood, "together");
  assert.ok(together.message.includes(String(buddyRecord.studyMinutesDone)));
  assert.match(together.message, /2 条记录/);
  assert.match(together.cheer, /一起/);

  const waiting = compareStudyDay({
    day,
    buddyRecord,
    userDay: { dateKey: "2026-12-19", count: 0, items: [], summary: "这一天还没有留下记录" },
    persona: "strict",
  });
  assert.equal(waiting.mood, "waiting_user");
  assert.match(waiting.message, /写一句/);
  assert.match(waiting.message, /分钟/);

  const starting = compareStudyDay({
    day,
    buddyRecord: buildBuddyStudyRecord(day, { nowMinutes: 0 }),
    userDay: { dateKey: "2026-12-19", count: 0, items: [], summary: "" },
    persona: "buddy",
  });
  assert.equal(starting.mood, "starting");
  assert.match(starting.message, /第一小步/);
});

test("场景对话：停下手里的事再开口，常见问题可本地回应", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  const block = day.studyBlocks[0];
  const opening = sceneOpeningLine({ persona: "gentle", block });
  assert.match(opening, /停下/);
  assert.ok(opening.includes(block.label));

  const record = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.match(localSceneReply({ text: "你现在在做什么？", goal, persona: "gentle", block }), /先停下来|停下来/);
  assert.match(localSceneReply({ text: "我有点学不进去", goal, persona: "gentle", block }), /每天练 20 分钟口语|最小/);
  assert.match(localSceneReply({ text: "一起加油", goal, persona: "buddy", block, buddyRecord: record }), /加油/);
  assert.match(localSceneReply({ text: "今天进度怎么样了", goal, persona: "strict", block, buddyRecord: record, userDay: { count: 1 } }), /已经留下了 1 条记录/);
  assert.equal(localSceneReply({ text: "帮我看看这道题", goal, persona: "gentle", block }), null);

  const bubble = sceneBubbleLine({ block, persona: "strict" });
  assert.ok(bubble.includes(block.label));
  const context = sceneChatContext({
    buddyName: "学习搭子",
    goal,
    persona: "gentle",
    block,
    day,
    buddyRecord: record,
    userDay: { count: 1, summary: "留下 1 条记录", items: [{ mode: "一句话", text: "练了口语" }] },
  });
  assert.match(context, /停下/);
  assert.match(context, /每天练 20 分钟口语/);
  assert.match(context, /练了口语/);
  assert.match(context, /一起进步/);
});

test("日程里有社交、外出、开会、活动等生活安排，并按天轮换", () => {
  const dates = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"];
  const days = dates.map((dateKey) => buildStudySceneDay({ goal, persona: "gentle", dateKey }));
  days.forEach((day) => {
    assert.ok(day.lifeBlocks.length >= 1);
    assert.equal(day.lifeCount, day.lifeBlocks.length);
    assert.match(day.headline, /生活安排/);
    day.blocks.forEach((block) => {
      assert.ok(["room", "cafe", "outdoor", "meeting"].includes(block.scene), `未知场景：${block.scene}`);
    });
    day.lifeBlocks.forEach((block) => {
      assert.ok(["social", "outing", "meeting", "activity"].includes(block.kind));
      assert.ok(block.scene !== "room");
    });
  });
  const kinds = new Set(days.map((day) => day.lifeBlocks[0].kind));
  assert.deepEqual([...kinds].sort(), ["activity", "meeting", "outing", "social"]);
  const social = days.flatMap((day) => day.lifeBlocks).find((block) => block.kind === "social");
  assert.ok(["cafe", "outdoor"].includes(social.scene));
});

test("足球、羽毛球、音乐等兴趣目标有对应的练习内容和场景", () => {
  const badminton = buildStudySceneDay({ goal: { title: "学羽毛球", task: "每周练 3 次羽毛球" }, persona: "buddy", dateKey: "2026-12-19" });
  assert.equal(badminton.focus, "sports");
  assert.ok(badminton.studyBlocks.some((block) => block.anim === "sports" && block.scene === "outdoor" && block.prop === "badminton"));
  assert.ok(badminton.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.ok(badminton.studyBlocks.some((block) => block.task.includes("羽毛球")));
  // 户外练完接上的短休息应该留在场边
  const outdoorIndex = badminton.blocks.findIndex((block) => block.anim === "sports");
  const nextBlock = badminton.blocks[outdoorIndex + 1];
  if (nextBlock && nextBlock.kind === "leisure" && nextBlock.minutes <= 30) {
    assert.equal(nextBlock.scene, "outdoor");
  }

  const football = buildStudySceneDay({ goal: { title: "练足球", task: "每周踢两次足球" }, persona: "buddy", dateKey: "2026-12-19" });
  assert.equal(football.focus, "sports");
  assert.ok(football.studyBlocks.some((block) => block.prop === "football" && block.anim === "sports"));
  assert.ok(football.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.ok(football.studyBlocks.some((block) => /颠球|传接球|绕桩|射门|对抗|录像|折返跑/.test(block.task)));

  const piano = buildStudySceneDay({ goal: { title: "学钢琴", task: "每天练 20 分钟钢琴" }, persona: "gentle", dateKey: "2026-12-19" });
  assert.equal(piano.focus, "music");
  assert.ok(piano.studyBlocks.some((block) => block.anim === "music_practice" && block.prop === "keys"));
  assert.ok(piano.studyBlocks.every((block) => block.scene === "room"));
  assert.ok(piano.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.ok(piano.studyBlocks.some((block) => block.task.includes("钢琴")));

  const guitar = buildStudySceneDay({ goal: { title: "学吉他", task: "每天练 20 分钟吉他" }, persona: "gentle", dateKey: "2026-12-19" });
  assert.equal(guitar.focus, "music");
  assert.ok(guitar.studyBlocks.some((block) => block.anim === "music_practice" && block.prop === "guitar"));
  assert.ok(guitar.studyBlocks.every((block) => block.task && block.detail.includes(block.task)));
  assert.ok(guitar.studyBlocks.some((block) => block.task.includes("吉他")));
});

test("搭子的当天记录同时包含学习与生活安排，对照时也会提到", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19" });
  const full = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.ok(full.lifeCount >= 1);
  assert.ok(full.records.some((record) => record.kind === "study"));
  assert.ok(full.records.some((record) => ["social", "outing", "meeting", "activity"].includes(record.kind)));
  assert.match(full.summary, /生活 \d+ 件/);
  assert.ok(full.lifeSummary.includes(full.lifeLabels[0]));
  const compared = compareStudyDay({
    day,
    buddyRecord: full,
    userDay: { dateKey: "2026-12-19", count: 1, items: [], summary: "留下 1 条记录" },
    persona: "gentle",
  });
  assert.ok(compared.message.includes(full.lifeLabels[0]));
  assert.ok(compared.lifeNote.includes(full.lifeLabels[0]));
  assert.ok(sceneBubbleLine({ block: day.lifeBlocks[0], persona: "gentle" }).includes(day.lifeBlocks[0].label));
});

test("可以问搭子接下来去哪，会说出接下来的生活/学习安排", () => {
  const day = buildStudySceneDay({ goal, persona: "buddy", dateKey: "2026-12-19" });
  const firstStudy = day.studyBlocks[0];
  const upcoming = day.blocks.find((block) => (
    block.startMin >= firstStudy.endMin
    && ["study", "social", "outing", "meeting", "activity", "leisure"].includes(block.kind)
  ));
  const reply = localSceneReply({ text: "你今天接下来还有什么安排呀？", goal, persona: "buddy", block: firstStudy, day });
  assert.ok(reply.includes(upcoming.label));

  const lifeBlock = day.lifeBlocks[0];
  const beforeLife = day.blocks[day.blocks.indexOf(lifeBlock) - 1];
  const reply2 = localSceneReply({ text: "待会去哪？", goal, persona: "gentle", block: beforeLife, day });
  assert.ok(reply2.includes(lifeBlock.label));
});

test("时间与日期辅助函数按北京时间输出", () => {
  const utcMidnight = new Date("2026-12-19T00:00:00.000Z");
  assert.equal(shanghaiMinutesOfDay(utcMidnight), 8 * 60);
  assert.equal(periodOfDay(7 * 60), "dawn");
  assert.equal(periodOfDay(10 * 60), "morning");
  assert.equal(periodOfDay(15 * 60), "afternoon");
  assert.equal(periodOfDay(20 * 60), "evening");
  assert.equal(periodOfDay(23 * 60), "night");
  assert.deepEqual(recentSceneDateKeys("2026-12-19", 3), ["2026-12-19", "2026-12-18", "2026-12-17"]);
});

test("自定义学习内容会进入搭子当天的 5 段学习，并可同步用户今日计划", () => {
  assert.deepEqual(sanitizeCustomStudyItems(["背 50 个单词", "做两篇阅读", "背 50 个单词", "  "]), ["背 50 个单词", "做两篇阅读"]);
  const customStudy = ["背 50 个单词", "做两篇阅读"];
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19", customStudy });
  assert.equal(day.customStudy, true);
  assert.deepEqual(day.customItems, customStudy);
  assert.equal(day.studyBlocks.length, 5);
  assert.ok(day.studyBlocks.every((block) => block.custom && customStudy.includes(block.task)));
  assert.ok(day.studyBlocks.some((block) => block.detail.includes("背 50 个单词")));
  assert.ok(day.studyBlocks.some((block) => block.detail.includes("做两篇阅读")));
  assert.ok(day.studyBlocks.every((block) => block.recordDetail && block.recordDetail.length > 30));
  assert.match(day.headline, /按你设定的内容/);

  const next = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-20", customStudy });
  assert.notEqual(next.studyBlocks[0].task, day.studyBlocks[0].task);

  const content = collectUserStudyContent({
    state: {
      study_plan: {
        tasks: [
          { id: "t1", title: "做两篇阅读", date: "2026-12-19" },
          { id: "t2", title: "背单词", date: "2026-12-18" },
        ],
      },
    },
    goal,
    dateKey: "2026-12-19",
    today: "2026-12-19",
  });
  assert.deepEqual(content.items, ["做两篇阅读", "每天练 20 分钟口语"]);
  assert.equal(content.source, "plan");
  const goalOnly = collectUserStudyContent({ state: {}, goal, dateKey: "2026-12-19", today: "2026-12-19" });
  assert.deepEqual(goalOnly.items, ["每天练 20 分钟口语"]);
  assert.equal(goalOnly.source, "goal");
});

test("记录对照展示真实做完的实质内容，而不是只报框架和数量", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19", customStudy: ["背 50 个单词", "做两篇阅读"] });
  const record = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.ok(record.notes.length >= 5);
  for (const note of record.notes) {
    assert.ok(note.detail.length >= 30);
    assert.ok(note.detail.includes(note.task));
    assert.match(note.detail, /\d/);
    assert.notEqual(note.detail, note.label);
  }
  const studyBlockDetails = new Set(day.studyBlocks.map((block) => block.detail));
  assert.ok(record.notes.every((note) => !studyBlockDetails.has(note.detail)));

  const userDay = {
    dateKey: "2026-12-19",
    count: 1,
    items: [{ mode: "一句话", text: "跟读了 5 句口语，第 3 句总卡壳", at: "" }],
    summary: "留下 1 条记录",
  };
  const compared = compareStudyDay({ day, buddyRecord: record, userDay, persona: "gentle" });
  assert.ok(compared.buddyHighlight.length > 20);
  assert.ok(compared.message.includes(compared.buddyHighlight.slice(0, 12)));
  assert.ok(compared.message.includes("跟读了 5 句口语"));
  assert.match(compared.message, /分钟/);
});

test("停下来聊天会自然接住情绪、帮用户解压，并给出贴合任务的学习方法", () => {
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-19", customStudy: ["背 50 个单词", "做两篇阅读"] });
  const block = day.studyBlocks[0];
  const record = buildBuddyStudyRecord(day, { nowMinutes: null });
  const userDay = { count: 1, items: [{ mode: "一句话", text: "背了 20 个单词", at: "" }], summary: "留下 1 条记录" };

  const method = localSceneReply({ text: "怎么背单词更有效？", goal, persona: "gentle", block, day, buddyRecord: record, userDay });
  assert.match(method, /回想|例句|单词/);
  assert.match(method, /小方法|方法/);

  const stressed = localSceneReply({ text: "我有点学不进去，好累", goal, persona: "gentle", block, day, buddyRecord: record, userDay });
  assert.match(stressed, /喝口水|呼几口气/);
  assert.match(stressed, /最小/);
  assert.match(stressed, /背 50 个单词/);
  assert.match(stressed, /回想|讲给我听/);

  const progress = localSceneReply({ text: "今天学到哪了？", goal, persona: "buddy", block, day, buddyRecord: record, userDay });
  const latestNote = record.notes[record.notes.length - 1];
  assert.ok(progress.includes(latestNote.label));
  assert.match(progress, /背了 20 个单词/);

  const context = sceneChatContext({ buddyName: "学习搭子", goal, persona: "gentle", block, day, buddyRecord: record, userDay });
  assert.match(context, /背 50 个单词/);
  assert.match(context, /松一口气/);
  assert.match(context, /费曼学习法/);
  assert.match(context, /真正好用的方法/);

  const feynman = localSceneReply({ text: "费曼学习法怎么用？", goal, persona: "gentle", block, day, buddyRecord: record, userDay });
  assert.match(feynman, /费曼学习法/);
  assert.match(feynman, /合上资料/);
  assert.match(feynman, /完全不懂的人听/);
});

test("「完成今天的一小步」这类泛化任务不会进入搭子计划与记录", () => {
  assert.equal(isGenericStudyTask("完成今天的一小步"), true);
  assert.equal(isGenericStudyTask("每天完成一小步"), true);
  assert.equal(isGenericStudyTask("今天完成一小步"), true);
  assert.equal(isGenericStudyTask("今天的小事"), true);
  assert.equal(isGenericStudyTask("每天练 20 分钟口语"), false);

  const genericGoal = { title: "我的学习目标", task: "完成今天的一小步", category: "考试" };
  const day = buildStudySceneDay({ goal: genericGoal, persona: "gentle", dateKey: "2026-12-19" });
  assert.ok(day.goalTask.length > 0);
  assert.equal(day.goalTask.includes("一小步"), false);
  assert.equal(day.headline.includes("一小步"), false);
  assert.ok(day.studyBlocks.every((block) => (
    !block.task.includes("一小步")
    && !block.detail.includes("一小步")
    && !block.recordDetail.includes("一小步")
  )));
  assert.ok(day.studyBlocks.every((block) => block.task && block.task !== "完成今天的一小步"));
  assert.ok(day.studyBlocks.some((block) => /阅读 30 页|复习数学考试 1 张试卷|物理选择题/.test(block.task)));
  const record = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.ok(record.notes.every((note) => !note.detail.includes("一小步")));
  assert.ok(record.notes.every((note) => note.detail.length > 30 && /\d/.test(note.detail)));
  const compared = compareStudyDay({
    day,
    buddyRecord: buildBuddyStudyRecord(day, { nowMinutes: 0 }),
    userDay: { count: 0, items: [], summary: "" },
    persona: "gentle",
  });
  assert.equal(compared.message.includes("一小步"), false);
  const synced = collectUserStudyContent({
    state: {
      study_plan: {
        tasks: [{ id: "t1", title: "完成今天的一小步", date: "2026-12-19" }],
      },
    },
    goal: genericGoal,
    dateKey: "2026-12-19",
    today: "2026-12-19",
  });
  assert.deepEqual(synced.items, []);
});


test("今日节奏按具体事项排期，并根据不同学习内容给出对应任务", () => {
  const cases = [
    { goal: { title: "课业学习", task: "" }, pattern: /阅读 30 页|数学考试|高频词|语文课文|物理选择题|错题本/ },
    { goal: { title: "足球", task: "每周踢两次足球" }, pattern: /颠球|传接球|绕桩|射门|对抗|录像|折返跑/ },
    { goal: { title: "摄影", task: "每周练摄影" }, pattern: /拍照|顺光|人像样片|构图|旧照片|相机|外拍/ },
    { goal: { title: "健身", task: "每周健身 3 次" }, pattern: /深蹲|俯卧撑|平板支撑|慢跑|哑铃|拉伸|核心训练/ },
    { goal: { title: "商务英语", task: "每天学 30 分钟" }, pattern: /商务英语|英文会议|邮件|商务电话|商务英语阅读|英文工作/ },
  ];
  for (const item of cases) {
    for (const dateKey of ["2026-12-19", "2026-12-20", "2026-12-21"]) {
      const day = buildStudySceneDay({ goal: item.goal, persona: "gentle", dateKey });
      assert.equal(day.studyBlocks.length, 5);
      for (const block of day.studyBlocks) {
        assert.ok(block.task && block.task.length >= 4);
        assert.match(block.task, /\d/);
        assert.doesNotMatch(block.task, /完成今天的一小步|把最难的一处拆小|核心内容和 3 个关键问题/);
        assert.ok(block.detail.includes(block.task));
        assert.ok(block.recordDetail.includes(block.task));
      }
      assert.ok(day.studyBlocks.some((block) => item.pattern.test(block.task)), `缺少对应内容：${item.goal.title}`);
      const record = buildBuddyStudyRecord(day, { nowMinutes: null });
      assert.ok(record.notes.length >= 5);
      for (const note of record.notes) {
        assert.ok(note.detail.includes(note.task));
        assert.match(note.detail, /\d/);
        assert.doesNotMatch(note.detail, /核心内容和 3 个关键问题|重新做了最卡的 2 处/);
      }
    }
  }
});

test("自定义大类学习内容会展开成具体事项，多个兴趣类型都能排进当天", () => {
  const day = buildStudySceneDay({
    goal: { title: "我的学习目标", task: "完成今天的一小步" },
    persona: "gentle",
    dateKey: "2026-12-19",
    customStudy: ["课业学习", "足球", "摄影", "健身", "商务英语"],
  });
  assert.equal(day.customStudy, true);
  assert.equal(day.studyBlocks.length, 5);
  assert.ok(day.studyBlocks.every((block) => block.custom));
  const tasks = day.studyBlocks.map((block) => block.task).join("；");
  assert.match(tasks, /阅读 30 页|数学考试|高频词|语文课文|物理选择题|错题本/);
  assert.match(tasks, /颠球|传接球|绕桩|射门|对抗|录像|折返跑/);
  assert.match(tasks, /拍照|顺光|人像样片|构图|旧照片|相机|外拍/);
  assert.match(tasks, /深蹲|俯卧撑|平板支撑|慢跑|哑铃|拉伸|核心训练/);
  assert.match(tasks, /商务英语|英文会议|邮件|商务电话|商务英语阅读|英文工作/);
  assert.doesNotMatch(tasks, /完成今天的一小步|把最难的一处拆小|核心内容和 3 个关键问题/);
  const record = buildBuddyStudyRecord(day, { nowMinutes: null });
  assert.ok(record.notes.every((note) => note.detail.length >= 30 && /\d/.test(note.detail)));
  const nextDay = buildStudySceneDay({
    goal: { title: "我的学习目标", task: "完成今天的一小步" },
    persona: "gentle",
    dateKey: "2026-12-20",
    customStudy: ["课业学习", "足球", "摄影", "健身", "商务英语"],
  });
  assert.notDeepEqual(nextDay.studyBlocks.map((block) => block.task), day.studyBlocks.map((block) => block.task));
});

test("今日 · 一起成长按三项逐行对应搭子与用户的内容", () => {
  const dateKey = "2026-12-19";
  const day = buildStudySceneDay({ goal, persona: "gentle", dateKey });
  const nextDay = buildStudySceneDay({ goal, persona: "gentle", dateKey: "2026-12-20" });
  const buddyRecord = buildBuddyStudyRecord(day, { nowMinutes: null });
  const userDay = collectUserStudyDay({
    state: {
      study_journal: [{
        id: "j1",
        date: dateKey,
        goal: goal.title,
        mode: "一句话",
        text: "跟读了 3 段口语并录下自己卡顿的地方",
        at: "2026-12-19T10:00:00.000Z",
      }],
    },
    goal,
    dateKey,
    today: dateKey,
  });
  const rows = buildStudyGrowthRows({ buddyRecord, userDay, dateKey, today: dateKey, nextDay });
  assert.deepEqual(rows.map((row) => row.key), ["activity", "learned", "tomorrow"]);
  assert.deepEqual(rows.map((row) => row.label), ["今天做了什么", "各自学到什么", "明天再做什么"]);
  assert.ok(rows.every((row) => row.buddy && row.buddy.length > 6));
  assert.ok(rows[0].defaultUser.includes("跟读了 3 段口语"));
  assert.ok(rows[0].defaultUser.includes("一句话"));
  assert.ok(rows[2].buddy.includes(nextDay.studyBlocks[0].task));
  assert.equal(rows[1].defaultUser, "");
  assert.equal(rows[2].defaultUser, "");

  const pastRows = buildStudyGrowthRows({ buddyRecord, userDay, dateKey, today: "2026-12-21", nextDay });
  assert.equal(pastRows[0].label, "这一天做了什么");
  assert.ok(pastRows[0].buddy.startsWith("这一天") || pastRows[0].buddy.includes("："));
  const emptyRows = buildStudyGrowthRows({
    buddyRecord: null,
    userDay: { items: [] },
    dateKey,
    today: dateKey,
    nextDay: null,
  });
  assert.ok(emptyRows[0].buddy.includes("还没有"));
  assert.equal(emptyRows[0].defaultUser, "");
  assert.ok(emptyRows[1].buddy.includes("还没有"));
  assert.ok(emptyRows[2].buddy.length > 4);
});

test("Reloaded study state separates personal check-ins, pending work and buddy examples", () => {
  const dateKey = "2026-12-19";
  const goal = { title: "复习", task: "第三题" };
  const unfinished = { id:"remaining", title:"第三题", date:dateKey, status:"partial" };
  const completed = { id:"check-in", title:"第二题", date:dateKey, status:"done" };
  const state = {
    study_journal:[{id:"demo",date:dateKey,source:"buddy",text:"完成第三题"}],
    study_plan:{tasks:[unfinished,completed,completed,{id:"tomorrow",title:"继续第三题",date:"2026-12-20",status:"pending"}]},
  };
  const restored = JSON.parse(JSON.stringify(state));
  const day = collectUserStudyDay({state:restored,goal,dateKey});
  assert.equal(day.doneTasks,1);
  assert.equal(day.partialTasks,1);
  assert.equal(day.items.some(item=>item.id==="demo"),false);
  assert.equal(collectUserStudyDay({state:restored,goal,dateKey:"2026-12-20"}).doneTasks,0);
});
