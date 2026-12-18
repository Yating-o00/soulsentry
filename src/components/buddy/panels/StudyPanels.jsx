// 学习搭子第一栏：陪学对话 + 今日学习计划卡 / 打卡 / 成长对照；
// 对话框里的番茄钟、任务打卡与灵活排期指令在本地直接落库，不走慢模型。
import React, { useRef } from "react";
import { toast } from "sonner";
import BuddyChatPanel from "./BuddyChatPanel";
import StudyCompanionPanel from "./StudyCompanionPanel";
import { useBuddyState } from "./shared";
import { useCreateCheckin } from "@/components/checkins/useCheckins";
import { interpretStudyChatCommand, studyPlanDateKey } from "@/lib/studyPlan";

export function StudyChatPanel({ buddy, profile, tint, projectTask = null, onOpenModule = null }) {
  const { state, patchAsync } = useBuddyState(buddy.id);
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const stateRef = useRef(state);
  stateRef.current = state;

  const handleBeforeSend = async ({ text, attachments }) => {
    if (Array.isArray(attachments) && attachments.length > 0) return null;
    const command = interpretStudyChatCommand({
      text,
      state: stateRef.current,
      today: studyPlanDateKey(),
      now: Date.now(),
      persona: profile?.persona || buddy?.defaultPersona || "gentle",
    });
    if (!command) return null;
    if (command.patch) {
      try {
        await patchAsync(command.patch);
      } catch (_error) {
        return { handled: true, reply: "刚才没能保存这次调整，可以再发一次，或到学习计划页面手动调整。" };
      }
    }
    if (command.kind === "timer_start" || command.kind === "timer_resume") {
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          const result = Notification.requestPermission?.();
          if (result && typeof result.catch === "function") result.catch(() => {});
        }
      } catch (_error) {
        // 浏览器不支持系统通知时仍保留页面提示音和 toast
      }
      toast.success(command.title || "番茄钟已开始");
    }
    if ((command.completedTask || (Array.isArray(command.completedTasks) && command.completedTasks.length > 0))
      && projectTask?.category === "checkin"
      && createCheckin?.mutateAsync) {
      const title = command.completedTask?.title
        || command.completedTasks.map((task) => task.title).join("、")
        || "学习任务";
      createCheckin.mutateAsync({
        note: `完成学习计划：${title}`.slice(0, 500),
        source: "study_plan",
      }).catch((error) => {
        if (error?.status !== 409 && error?.data?.error !== "ALREADY_CHECKED_TODAY") {
          console.warn("[study/chat] 打卡同步失败:", error?.message || error);
        }
      });
    }
    return { handled: true, reply: command.reply };
  };

  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      onBeforeSend={handleBeforeSend}
      artifacts={({ prefill, send, focusChat }) => (
        <StudyCompanionPanel
          buddy={buddy}
          profile={profile}
          tint={tint}
          projectTask={projectTask}
          prefill={prefill}
          send={send}
          focusChat={focusChat}
          onOpenModule={onOpenModule}
        />
      )}
    />
  );
}
