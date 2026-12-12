// 学习搭子第一栏：陪学对话 + 共同学习面板（目标、同修、自由记录、成长对照）。
import React from "react";
import BuddyChatPanel from "./BuddyChatPanel";
import StudyCompanionPanel from "./StudyCompanionPanel";

export function StudyChatPanel({ buddy, profile, tint, projectTask = null }) {
  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      artifacts={({ prefill, send, focusChat }) => (
        <StudyCompanionPanel
          buddy={buddy}
          profile={profile}
          tint={tint}
          projectTask={projectTask}
          prefill={prefill}
          send={send}
          focusChat={focusChat}
        />
      )}
    />
  );
}
