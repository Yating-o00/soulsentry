// 搭子分享二维码可能编码完整链接、站内路径或纯邀请码。
// - 自定义搭子的共享副本：/invite/:code，扫码后回到当前站点走既有接受流程
// - 内置搭子的分享：/buddyclaim?buddy=:id，扫码后直接进入当前站点的认领流程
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
 * - { type: "invite", code }：协同邀请页，接受后获得共享副本
 * - { type: "claim", buddyId }：认领页，直接认领同款搭子
 */
export function parseBuddyShareTarget(value) {
  const text = String(value || "").trim();
  if (!text) return null;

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
