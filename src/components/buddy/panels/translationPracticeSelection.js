import { selectTranslationRehearsal } from "../../../lib/languageTranslate.js";

// The theater route passes at most ten entries to the rehearsal generator.
export const MAX_PRACTICE_ENTRIES = 10;

export function capturePracticeSelection(context, scope, ids = []) {
  if (!context) return null;
  const source = { session_id: context.sessionId, scope };
  if (scope === "selection") {
    const wanted = new Set(ids);
    source.entry_ids = [...context.entries].reverse().filter(entry => wanted.has(entry.id)).map(entry => entry.id);
    if (source.entry_ids.length !== ids.length) return null;
  }
  const entries = selectTranslationRehearsal(context.entries, source);
  if (!entries) return null;
  return { key: context.key, source, content: JSON.stringify(entries) };
}

export function practiceSelectionMatches(context, selection) {
  if (!selection || context?.key !== selection.key) return false;
  const entries = selectTranslationRehearsal(context.entries, selection.source);
  return entries !== null && JSON.stringify(entries) === selection.content;
}

export async function practiceContentVersion(selection) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("当前页面无法核对译文版本，请在安全连接下重新打开后再试。");
  }
  const bytes = new TextEncoder().encode(selection.content);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return "sha256:" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
