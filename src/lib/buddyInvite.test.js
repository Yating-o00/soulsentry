import test from "node:test";
import assert from "node:assert/strict";
import { parseBuddyInviteCode } from "./buddyInvite.js";

test("从搭子邀请链接、站内路径和纯邀请码里取出邀请码", () => {
  assert.equal(
    parseBuddyInviteCode("https://www.xinzhan-soulsentry.cn/invite/AbCd1234xyz"),
    "AbCd1234xyz"
  );
  assert.equal(
    parseBuddyInviteCode("/invite/AbCd1234xyz?auto=accept"),
    "AbCd1234xyz"
  );
  assert.equal(
    parseBuddyInviteCode("www.xinzhan-soulsentry.cn/invite/AbCd1234xyz/"),
    "AbCd1234xyz"
  );
  assert.equal(parseBuddyInviteCode("AbCd1234xyz"), "AbCd1234xyz");
});

test("普通链接和无效内容不会被当成邀请码", () => {
  assert.equal(parseBuddyInviteCode("https://www.xinzhan-soulsentry.cn/"), null);
  assert.equal(parseBuddyInviteCode("https://example.com/invite/short"), null);
  assert.equal(parseBuddyInviteCode(""), null);
  assert.equal(parseBuddyInviteCode(null), null);
});
