import test from "node:test";
import assert from "node:assert/strict";
import {
  continueSelfReflectionSession,
  isSelfReflectionCancel,
  isSelfReflectionStart,
  selfReflectionStartReply,
  startSelfReflectionSession,
} from "./companionBuddySkills.js";

test("识别自我照见开始与取消", () => {
  assert.equal(isSelfReflectionStart("我们现在进行一下自我照见的练习"), true);
  assert.equal(isSelfReflectionStart("自我照见是什么"), false);
  assert.equal(isSelfReflectionStart("帮我记录今天学习30分钟"), false);
  assert.equal(isSelfReflectionCancel("算了，先不做了"), true);
  assert.equal(isSelfReflectionCancel("我想退出这个项目"), false);
});

test("自我照见对话按步骤推进并给出记录", async () => {
  const session = startSelfReflectionSession({ buddyId: "custom_psych" });
  assert.match(selfReflectionStartReply(), /最近发生了什么/);
  const first = await continueSelfReflectionSession({ session, text: "开会时被打断" });
  assert.equal(first.session.step, "interpretation");
  const second = await continueSelfReflectionSession({ session: first.session, text: "大家不重视我，很委屈" });
  assert.equal(second.session.step, "alternative");
  assert.equal(second.session.data.event.emotion, "委屈");
  const third = await continueSelfReflectionSession({ session: second.session, text: "对方可能只是赶时间" });
  assert.equal(third.session.step, "action");
  const fourth = await continueSelfReflectionSession({ session: third.session, text: "明天先确认议程" });
  assert.equal(fourth.session.step, "belief");
  const final = await continueSelfReflectionSession({ session: fourth.session, text: "我可以先把想法说清楚" });
  assert.equal(final.session, null);
  assert.ok(final.record);
  assert.equal(final.record.status, "completed");
  assert.equal(final.record.event.fact, "开会时被打断");
  assert.equal(final.record.perspectives.situation, "对方可能只是赶时间");
  assert.equal(final.record.experiment.action, "明天先确认议程");
  assert.equal(final.record.review.newBelief, "我可以先把想法说清楚");
  assert.ok(final.receipt);
  assert.match(final.reply, /自我照见/);
});

test("自我照见对话中可以中途停止", async () => {
  const session = startSelfReflectionSession({ buddyId: "custom_psych" });
  const cancelled = await continueSelfReflectionSession({ session, text: "暂停" });
  assert.equal(cancelled.session, null);
  assert.equal(cancelled.record, null);
});
