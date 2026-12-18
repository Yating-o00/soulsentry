import test from "node:test";
import assert from "node:assert/strict";
import { claimedBuddyIdForShare, inviteCodeFromShareResponse, parseBuddyInviteCode, parseBuddyShareTarget } from "./buddyInvite.js";

test("分享接口无论返回嵌套 invite、扁平 code 还是 url，都能取出邀请码", () => {
  assert.equal(
    inviteCodeFromShareResponse({ invite: { code: "AbCd1234xyz" }, url: "/invite/AbCd1234xyz" }),
    "AbCd1234xyz"
  );
  assert.equal(inviteCodeFromShareResponse({ code: "AbCd1234xyz" }), "AbCd1234xyz");
  assert.equal(inviteCodeFromShareResponse({ url: "/invite/AbCd1234xyz" }), "AbCd1234xyz");
  assert.equal(inviteCodeFromShareResponse({ invite: {} }), "");
  assert.equal(inviteCodeFromShareResponse(null), "");
});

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

test("二维码内容能区分协同邀请和搭子认领页", () => {
  assert.deepEqual(
    parseBuddyShareTarget("https://www.xinzhan-soulsentry.cn/invite/AbCd1234xyz"),
    { type: "invite", code: "AbCd1234xyz" }
  );
  // 内置搭子的分享链接：进入认领流程
  assert.deepEqual(
    parseBuddyShareTarget("https://www.xinzhan-soulsentry.cn/buddyclaim?buddy=running"),
    { type: "claim", buddyId: "running" }
  );
  assert.deepEqual(
    parseBuddyShareTarget("/BuddyClaim/?buddy=study"),
    { type: "claim", buddyId: "study" }
  );
  assert.deepEqual(
    parseBuddyShareTarget("www.xinzhan-soulsentry.cn/buddyclaim?from=share&buddy=morning"),
    { type: "claim", buddyId: "morning" }
  );
});

test("新的搭子空间预览链接会被识别为预览，而不是直接认领", () => {
  assert.deepEqual(
    parseBuddyShareTarget("https://www.xinzhan-soulsentry.cn/buddy-preview/study"),
    { type: "preview", buddyId: "study" }
  );
  assert.deepEqual(
    parseBuddyShareTarget("https://www.xinzhan-soulsentry.cn/invite/AbCd1234xyz/preview?accept=1"),
    { type: "invite", code: "AbCd1234xyz", preview: true }
  );
});

test("无关二维码不会被当成搭子分享", () => {
  assert.equal(parseBuddyShareTarget("https://example.com/"), null);
  assert.equal(parseBuddyShareTarget("https://example.com/buddyclaim"), null);
  assert.equal(parseBuddyShareTarget(""), null);
  assert.equal(parseBuddyShareTarget(null), null);
});


test("已认领判断：内置搭子、源搭子所有者和共享副本都能识别", () => {
  assert.equal(claimedBuddyIdForShare({
    mode: "builtin",
    buddyId: "study",
    mine: { buddies: { study: { status: "active" } } },
  }), "study");
  assert.equal(claimedBuddyIdForShare({
    mode: "builtin",
    buddyId: "study",
    mine: { buddies: { study: { status: "claimed" } } },
  }), "");
  const inviteData = { shared_buddy: { buddy_id: "custom_owner" } };
  assert.equal(claimedBuddyIdForShare({
    mode: "invite",
    mine: { buddies: { custom_owner: { status: "active" } } },
    inviteData,
  }), "custom_owner");
  assert.equal(claimedBuddyIdForShare({
    mode: "invite",
    mine: {
      buddies: { custom_copy: { status: "active" } },
      custom_buddies: { custom_copy: { shared_from: { buddy_id: "custom_owner" } } },
    },
    inviteData,
  }), "custom_copy");
  assert.equal(claimedBuddyIdForShare({
    mode: "invite",
    mine: {
      buddies: { custom_copy: { status: "claimed" } },
      custom_buddies: { custom_copy: { shared_from: { buddy_id: "custom_owner" } } },
    },
    inviteData,
  }), "");
});
