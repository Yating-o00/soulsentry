// 生成 .ics 日历文件，让未注册的被分享者也能在约定时间收到自己设备的提醒
function fmt(date) {
  return new Date(date).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

// RFC 5545 TEXT values must escape separators and line breaks.
function escapeText(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

export function buildTaskIcs(task, now = new Date()) {
  const start = task.reminder_time ? new Date(task.reminder_time) : new Date(now.getTime() + 3600000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SoulSentry//Collaboration//CN",
    "BEGIN:VEVENT",
    `UID:${task.id}@soulsentry`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${escapeText(task.title || "共同约定")}`,
    `DESCRIPTION:${escapeText(task.description || "")}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:约定提醒",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

export function downloadTaskIcs(task) {
  const blob = new Blob([buildTaskIcs(task)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(task.title || "约定").slice(0, 20)}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
