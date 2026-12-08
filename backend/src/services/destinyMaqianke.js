// 马前课（小六壬掌诀）：以农历月、日、时落六宫，给一条轻量的文化提示。
// 只作日常自省与节奏参考，不预测具体事件，也不替代现实判断。
import { Solar } from "lunar-javascript";

const DISCLAIMER = "马前课属于传统掌诀文化，提示的是当下节奏与心态，不是对具体事件、健康、投资或关系的确定性预测。";

const PALACES = [
  {
    key: "daan", name: "大安", element: "木", direction: "东", tone: "steady",
    traditional: "大安事事昌，求财在坤方，失物去不远，宅舍保安康。",
    modern: "今天的节奏偏稳，适合把已经确定的事往前推一小步。不必急着证明什么，稳住自己的步调就是优势。",
    focus: "稳定、守成、把基础打牢",
    yi: ["整理计划", "完成一件拖了很久的小事", "和信任的人确认边界"],
    ji: ["为了求快打乱节奏", "在没有核实前做重大承诺"],
  },
  {
    key: "liulian", name: "留连", element: "水", direction: "北", tone: "flowing",
    traditional: "留连事难成，求谋日未明，官事只宜缓，去者未回程。",
    modern: "有些事今天更适合观察而不是定论。留连不是停滞，而是提醒你：信息还没齐，先让事情再走一会儿。",
    focus: "等待、复盘、补信息",
    yi: ["补齐信息", "复盘最近的卡点", "给自己留一点空白"],
    ji: ["反复催促对方", "因为暂时没结果就否定自己"],
  },
  {
    key: "suxi", name: "速喜", element: "火", direction: "南", tone: "bright",
    traditional: "速喜喜来临，求财向南行，失物申未午，逢人路上寻。",
    modern: "今天容易出现沟通顺畅、消息回流的小窗口。适合把想说的话说清楚，也适合推进一件需要回应的具体事。",
    focus: "沟通、回应、抓住小窗口",
    yi: ["发出那条重要的消息", "约一次短而明确的沟通", "把好消息分享出去"],
    ji: ["同时开太多战线", "把兴奋当成已经完成的成果"],
  },
  {
    key: "chikou", name: "赤口", element: "金", direction: "西", tone: "cautious",
    traditional: "赤口主口舌，官非切要防，失物急去寻，行人有惊慌。",
    modern: "今天要留意措辞和边界，尤其是容易起争执的话题。先确认事实、再表达感受，很多口舌可以化成一次清楚的沟通。",
    focus: "边界、措辞、避免误伤",
    yi: ["先写下来再发送", "把事实和情绪分开说", "重要沟通留一点缓冲"],
    ji: ["在情绪高点争论对错", "用讽刺或试探表达需要"],
  },
  {
    key: "xiaoji", name: "小吉", element: "木", direction: "东", tone: "gentle",
    traditional: "小吉最吉昌，路上好商量，阴人来报喜，失物在坤方。",
    modern: "今天容易遇到愿意帮忙的人，或在一件小事上感到被接住。适合协作、示弱、接受别人的好意，也适合给自己一点奖励。",
    focus: "协作、贵人、小确幸",
    yi: ["主动请人帮一个小忙", "接受一个善意的提议", "记录今天的小确幸"],
    ji: ["什么都自己扛", "把别人的帮助当成理所当然"],
  },
  {
    key: "kongwang", name: "空亡", element: "土", direction: "中", tone: "open",
    traditional: "空亡事不祥，阴人多乖张，求财无利益，行人有灾殃。",
    modern: "今天更适合留白和收束，不必把所有事都填满。空出来的位置，可能正好让你看清什么才是真正重要的。",
    focus: "留白、休息、放下执念",
    yi: ["减少一个不必要的安排", "整理桌面或手机", "早点休息"],
    ji: ["硬推没有反馈的事", "用忙碌填满所有空隙"],
  },
];

function parseMoment(date, time) {
  const now = new Date(Date.now() + 8 * 3600000);
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : now.toISOString().slice(0, 10);
  const timeText = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : now.toISOString().slice(11, 16);
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  return { dateText, timeText, year, month, day, hour: Math.min(23, hour), minute: Math.min(59, minute) };
}

const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export function castMaqianke({ date, time } = {}) {
  const moment = parseMoment(date, time);
  const solar = Solar.fromYmdHms(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0);
  const lunar = solar.getLunar();
  const lunarMonth = Math.max(1, Math.abs(lunar.getMonth()));
  const lunarDay = Math.max(1, lunar.getDay());
  const timeZhi = lunar.getTimeZhi();
  const hourNumber = Math.max(1, ZHI_ORDER.indexOf(timeZhi) + 1);
  const monthIndex = (lunarMonth - 1) % PALACES.length;
  const dayIndex = (monthIndex + lunarDay - 1) % PALACES.length;
  const hourIndex = (dayIndex + hourNumber - 1) % PALACES.length;
  const palace = PALACES[hourIndex];
  return {
    ...palace,
    method: "马前课 · 小六壬",
    date: moment.dateText,
    time: moment.timeText,
    lunar_date: `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    day_gan_zhi: lunar.getDayInGanZhiExact(),
    time_zhi: `${timeZhi}时`,
    numbers: {
      year_zhi: lunar.getYearZhi(),
      month: lunarMonth,
      day: lunarDay,
      hour: hourNumber,
      month_index: monthIndex + 1,
      day_index: dayIndex + 1,
      hour_index: hourIndex + 1,
    },
    disclaimer: DISCLAIMER,
  };
}

export { DISCLAIMER as MAQIANKE_DISCLAIMER, PALACES as MAQIANKE_PALACES };
