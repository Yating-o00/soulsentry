// 搭子分享二维码可能编码完整链接、站内路径或纯邀请码。
// - 自定义搭子的共享副本：/invite/:code，扫码后回到当前站点走接受/预览流程
// - 内置搭子的分享：/buddy-preview/:id，先看搭子空间，再登录认领
// 这样朋友在别的域名/环境生成的二维码也能扫。
const INVITE_CODE_RE = /^[A-Za-z0-9_-]{6,64}$/;
const CLAIM_PATH_RE = /\/buddy-?claim\/?(?:[?#]|$)/i;
const BUDDY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** 分享接口可能返回 { invite: { code } }、{ code } 或 { url: "/invite/..." }，统一取出邀请码。 */
export function inviteCodeFromShareResponse(response) {
  if (!response || typeof response !== "object") return "";
  const invite = response.invite && typeof response.invite === "object" ? response.invite : response;
  const direct = String(invite?.code || "").trim();
  if (INVITE_CODE_RE.test(direct)) return direct;
  const fromUrl = parseBuddyInviteCode(response.url || invite?.url || "");
  return fromUrl || "";
}

export function parseBuddyInviteCode(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (INVITE_CODE_RE.test(text)) return text;
  const match = text.match(/\/invite\/([A-Za-z0-9_-]{6,64})(?:\/)?(?:[?#]|$)/);
  return match ? match[1] : null;
}

/**
 * 解析朋友分享的搭子二维码/链接，返回扫码后该去的地方：
 * - { type: "invite", code, preview? }：搭子/协同邀请页；preview=true 直接进公开搭子空间
 * - { type: "preview", buddyId }：内置搭子的公开空间预览，登录后再认领
 * - { type: "claim", buddyId }：旧版认领链接，直接进入认领对话
 */
export function parseBuddyShareTarget(value) {
  const text = String(value || "").trim();
  if (!text) return null;

  // 新的公开预览链接：/invite/:code/preview 或 /buddy-preview/:id
  const invitePreview = text.match(/\/invite\/([A-Za-z0-9_-]{6,64})\/preview(?:\/)?(?:[?#]|$)/);
  if (invitePreview) return { type: "invite", code: invitePreview[1], preview: true };
  const buddyPreview = text.match(/\/buddy-preview\/([A-Za-z0-9_-]{1,64})(?:\/)?(?:[?#]|$)/);
  if (buddyPreview) return { type: "preview", buddyId: buddyPreview[1] };

  const inviteCode = parseBuddyInviteCode(text);
  if (inviteCode) return { type: "invite", code: inviteCode };

  // 认领页链接：https://…/buddyclaim?buddy=study（兼容旧路由 /BuddyClaim）
  if (CLAIM_PATH_RE.test(text)) {
    try {
      const url = new URL(text, "https://placeholder.local");
      const buddyId = url.searchParams.get("buddy") || "";
      if (BUDDY_ID_RE.test(buddyId)) return { type: "claim", buddyId };
    } catch (_error) {
      // 非标准 URL 走下面的正则兜底
    }
    const match = text.match(/[?&]buddy=([A-Za-z0-9_-]{1,64})/);
    if (match) return { type: "claim", buddyId: match[1] };
  }

  return null;
}


/**
 * 分享链接打开后，判断当前登录用户是否已经认领过这颗搭子。
 * 返回已认领的 buddy id；没有则返回空串。
 */
export function claimedBuddyIdForShare({ mode, buddyId, mine, inviteData } = {}) {
  if (!mine) return "";
  if (mode === "builtin") {
    return mine.buddies?.[buddyId]?.status === "active" ? buddyId : "";
  }
  const sourceBuddyId = inviteData?.shared_buddy?.buddy_id;
  if (!sourceBuddyId) return "";
  if (mine.buddies?.[sourceBuddyId]?.status === "active") return sourceBuddyId;
  const sharedEntry = Object.entries(mine.custom_buddies || {}).find(
    ([, item]) => item?.shared_from?.buddy_id === sourceBuddyId
  );
  if (!sharedEntry) return "";
  const sharedId = sharedEntry[1]?.id || sharedEntry[0];
  return mine.buddies?.[sharedId]?.status === "active" ? sharedId : "";
}
