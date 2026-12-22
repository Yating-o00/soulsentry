import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeTranslateHistory } from "../../../lib/languageTranslate.js";
import { capturePracticeSelection, practiceSelectionMatches } from "./translationPracticeSelection.js";

function turn(id, translation = id) {
  return { id, session_id: "demo", source_text: "合成原文 " + id, translation, language: "en" };
}

function context(entries, key = "demo") {
  return { key, sessionId: "demo", entries: sanitizeTranslateHistory(entries) };
}

test("submits only selected IDs in transcript order, and rejects empty or missing IDs", () => {
  const conversation = context([turn("third"), turn("second"), turn("first")]);
  const selection = capturePracticeSelection(conversation, "selection", ["third", "first"]);
  assert.deepEqual(selection.source, { scope: "selection", session_id: "demo", entry_ids: ["first", "third"] });
  assert.equal(capturePracticeSelection(conversation, "selection", []), null);
  assert.equal(capturePracticeSelection(conversation, "selection", ["missing"]), null);
  assert.equal(capturePracticeSelection(conversation, "selection", ["first", "first"]), null);
  assert.deepEqual(capturePracticeSelection(conversation, "whole_session").source, {
    scope: "whole_session", session_id: "demo",
  });
});

test("a local selection survives unrelated edits and rejects changes to the selected content", () => {
  const selection = capturePracticeSelection(context([turn("b"), turn("a")]), "selection", ["a"]);
  assert.ok(practiceSelectionMatches(context([turn("new"), turn("b", "Updated"), turn("a")]), selection));
  assert.equal(practiceSelectionMatches(context([turn("b")]), selection), false);
  assert.equal(practiceSelectionMatches(context([turn("a", "Revised")]), selection), false);
  assert.equal(practiceSelectionMatches(context([turn("a")], "switched"), selection), false);
  assert.equal(practiceSelectionMatches(null, selection), false);
});

test("whole-session selection expires when entries are appended or reordered", () => {
  const conversation = context([turn("b"), turn("a")]);
  const selection = capturePracticeSelection(conversation, "whole_session");
  assert.ok(practiceSelectionMatches(conversation, selection));
  assert.equal(practiceSelectionMatches(context([turn("c"), ...conversation.entries]), selection), false);
  assert.equal(practiceSelectionMatches(context([...conversation.entries].reverse()), selection), false);
});
