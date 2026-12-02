// 搭子邀请二维码可能编码完整链接、站内路径或纯邀请码。
// 扫码端只取邀请码，再回到当前站点的 /invite/:code 走既有接受流程，
// 这样朋友在别的域名/环境生成的二维码也能扫。
const INVITE_CODE_RE = /^[A-Za-z0-9_-]{6,64}$/;

export function parseBuddyInviteCode(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (INVITE_CODE_RE.test(text)) return text;
  const match = text.match(/\/invite\/([A-Za-z0-9_-]{6,64})(?:\/)?(?:[?#]|$)/);
  return match ? match[1] : null;
}
