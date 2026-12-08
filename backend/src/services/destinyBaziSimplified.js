// 简化八字排盘：不依赖外部排盘库的四柱算法。
// 规则：年柱以立春换年，月柱以十二「节」换月，日柱按 2000-01-01 戊午日累加，
// 时柱用五鼠遁；晚子时（23:00 后）按次日日柱。五行强弱是结构化权重，不是命运结论。
import { Lunar, Solar } from "lunar-javascript";
import {
  BRANCHES, BRANCH_ELEMENTS, BRANCH_ZODIAC, ELEMENT_CONTROLS, ELEMENT_GENERATES, ELEMENTS, HIDDEN_STEMS,
  STEMS, STEM_ELEMENTS, branchRelation, ganZhiFromIndex, stemElement, tenGod, tenGodGroup,
} from "./destinyGanzhi.js";
import { buildBaziShensha, buildChengGu, buildDaYunDetails, naYinOf } from "./destinyBaziExtras.js";

const JIE_MONTH_INDEX = {
  立春: 0, 惊蛰: 1, 清明: 2, 立夏: 3, 芒种: 4, 小暑: 5,
  立秋: 6, 白露: 7, 寒露: 8, 立冬: 9, 大雪: 10, 小寒: 11,
};
const JIE_NAMES = Object.keys(JIE_MONTH_INDEX);
const MONTH_BRANCH_ORDER = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]; // 寅卯辰巳午未申酉戌亥子丑
const DAY_ANCHOR_UTC = Date.UTC(2000, 0, 1);
const DAY_ANCHOR_INDEX = 54; // 2000-01-01 为戊午日
const STEM_PERSONALITY = {
  甲: "像一棵向上生长的树：重原则、有担当，习惯先把框架立起来。压力大时容易固执，学会在关键处弯一弯，反而走得更远。",
  乙: "像藤蔓与花草：适应力强、善于借力，对人细腻。容易为了顾全关系而委屈自己，练习把真实需求说出口。",
  丙: "像太阳：外放、热情、愿意照亮别人，行动力强。注意力容易分散，给自己设一个固定的收束点会更有成果。",
  丁: "像灯火：敏感、专注、有温度，擅长在细节里照顾人。情绪起伏时先照顾自己的能量，不必一直做那个懂事的人。",
  戊: "像山：稳、能扛事、重承诺，是别人愿意依靠的类型。容易把责任全揽在身上，定期放下一点，关系会更轻松。",
  己: "像田园土：务实、包容、善于整合资源，做事有耐心。容易想得多做得慢，先完成一个小版本，比继续准备更重要。",
  庚: "像刀剑：直接、果断、讲义气，遇到问题愿意正面解决。表达锋利时容易伤人，先讲事实再讲感受，会更有说服力。",
  辛: "像珠玉：审美与分寸感强，重品质、重细节，外柔内刚。对人对己都容易高标准，允许一点不完美，心会松下来。",
  壬: "像江河：视野大、点子多、适应变化，喜欢探索与流动。容易同时开太多口子，选一条主河道，才能汇成势。",
  癸: "像雨露：直觉敏锐、共情力强，善于润物细无声。容易吸收别人的情绪，给自己留独处和清理的时间。",
};
const MONTH_LABELS = ["寅月", "卯月", "辰月", "巳月", "午月", "未月", "申月", "酉月", "戌月", "亥月", "子月", "丑月"];
const BRANCH_MONTH_APPROX = { 寅: "2 月", 卯: "3 月", 辰: "4 月", 巳: "5 月", 午: "6 月", 未: "7 月", 申: "8 月", 酉: "9 月", 戌: "10 月", 亥: "11 月", 子: "12 月", 丑: "1 月" };
const JIE_APPROX = ["立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪", "小寒"];
const DISCLAIMER = "八字排盘采用简化确定性算法（年柱立春、月柱节气、日柱累加、时柱五鼠遁），五行强弱为权重模型；它属于传统文化研究与自我观察，不构成对命运、医疗、法律、投资或关系的确定性判断。";

function pad(value) {
  return String(value).padStart(2, "0");
}

function parseClock(time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || ""));
  if (!match) return { hour: 12, minute: 0 };
  return {
    hour: Math.max(0, Math.min(23, Number(match[1]))),
    minute: Math.max(0, Math.min(59, Number(match[2]))),
  };
}

function dateParts(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  if (!match) throw new Error("出生日期格式应为 YYYY-MM-DD");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new Error("出生日期不合法");
  return { year, month, day };
}

function utcMs(year, month, day, hour = 0, minute = 0) {
  return Date.UTC(year, month - 1, day, hour - 8, minute, 0);
}

function civilDayNumber(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

/** 收集出生年前后各一年的十二节时刻，用于精确换月、换年。 */
function collectJieMoments(year) {
  const events = [];
  const seen = new Set();
  for (const targetYear of [year - 1, year, year + 1]) {
    let table;
    try {
      table = Solar.fromYmd(targetYear, 6, 1).getLunar().getJieQiTable();
    } catch (_error) {
      continue;
    }
    for (const name of JIE_NAMES) {
      const solar = table?.[name];
      if (!solar) continue;
      const moment = utcMs(solar.getYear(), solar.getMonth(), solar.getDay(), solar.getHour(), solar.getMinute());
      if (seen.has(moment)) continue;
      seen.add(moment);
      events.push({ name, moment, monthIndex: JIE_MONTH_INDEX[name] });
    }
  }
  return events.sort((a, b) => a.moment - b.moment);
}

function latestBefore(events, timestamp, predicate = () => true) {
  let found = null;
  for (const event of events) {
    if (event.moment > timestamp) break;
    if (predicate(event)) found = event;
  }
  return found;
}

function hourBranchIndex(hour) {
  return Math.floor((hour + 1) / 2) % 12;
}

function hiddenStemList(branch) {
  return HIDDEN_STEMS[branch] || [];
}

function branchWeights(branch, multiplier) {
  const hidden = hiddenStemList(branch);
  const weights = [0.6, 0.25, 0.15];
  return hidden.map((stem, index) => ({
    stem,
    element: stemElement(stem),
    weight: (weights[index] || 0.1) * 12 * multiplier,
  }));
}

function elementRole(element, dayElement) {
  if (element === dayElement) return "比劫";
  if (ELEMENT_GENERATES[element] === dayElement) return "印星";
  if (ELEMENT_GENERATES[dayElement] === element) return "食伤";
  if (ELEMENT_CONTROLS[dayElement] === element) return "财星";
  return "官杀";
}

function buildFiveElements(pillars, dayStem) {
  const dayElement = stemElement(dayStem);
  const scores = Object.fromEntries(ELEMENTS.map((element) => [element, 0]));
  const add = (element, weight) => {
    if (scores[element] !== undefined) scores[element] += weight;
  };
  const stemWeights = { year: 8, month: 12, day: 10, hour: 8 };
  const branchMultipliers = { year: 1.0, month: 1.9, day: 1.2, hour: 1.0 };
  for (const [key, pillar] of Object.entries(pillars)) {
    add(stemElement(pillar.stem), stemWeights[key] || 8);
    for (const item of branchWeights(pillar.branch, branchMultipliers[key] || 1)) add(item.element, item.weight);
  }
  const total = Object.values(scores).reduce((sum, value) => sum + value, 0) || 1;
  const list = ELEMENTS.map((element) => ({
    element,
    score: Math.round((scores[element] / total) * 1000) / 10,
    pct: Math.round((scores[element] / total) * 100),
    role: elementRole(element, dayElement),
  }));
  const max = Math.max(...list.map((item) => item.score));
  const min = Math.min(...list.map((item) => item.score));
  for (const item of list) {
    item.level = item.score === max ? "旺" : item.score === min ? "弱" : "中";
  }
  return list;
}

function buildDayMasterStrength(pillars, fiveElements, dayStem) {
  const dayElement = stemElement(dayStem);
  const support = fiveElements
    .filter((item) => item.element === dayElement || ELEMENT_GENERATES[item.element] === dayElement)
    .reduce((sum, item) => sum + item.pct, 0);
  const monthPillar = pillars.month;
  const monthElement = BRANCH_ELEMENTS[BRANCHES.indexOf(monthPillar.branch)];
  const monthSupports = monthElement === dayElement || ELEMENT_GENERATES[monthElement] === dayElement;
  const dayBranchElement = BRANCH_ELEMENTS[BRANCHES.indexOf(pillars.day.branch)];
  const rootSupports = dayBranchElement === dayElement || hiddenStemList(pillars.day.branch).some((stem) => stemElement(stem) === dayElement);
  const label = support >= 56 ? "偏强" : support <= 40 ? "偏弱" : "中和";
  return {
    label,
    support_pct: support,
    notes: [
      monthSupports ? `得令：月支${monthPillar.branch}${monthElement}生扶日主` : `失令：月支${monthPillar.branch}${monthElement}不直接生扶日主`,
      rootSupports ? `得地：日支${pillars.day.branch}有根` : `根气一般：日支${pillars.day.branch}的帮扶有限`,
      support >= 56 ? "整体生扶力量偏多，做事宜主动泄秀、把能量用在具体产出上" : support <= 40 ? "整体生扶力量偏少，重要决定前先借助伙伴、流程和环境" : "生扶与消耗大致平衡，节奏感比蛮力更重要",
    ],
  };
}

function buildPillars({ date, time, gender = "female" }) {
  const { year, month, day } = dateParts(date);
  const { hour, minute } = parseClock(time);
  const timestamp = utcMs(year, month, day, hour, minute);
  const events = collectJieMoments(year);
  const currentJie = latestBefore(events, timestamp);
  if (!currentJie) throw new Error("无法计算节气，请检查日期");
  const latestLichun = latestBefore(events, timestamp, (event) => event.name === "立春");
  // 用立春事件本身的公历年份作为干支年，避免 1 月出生被算进下一年。
  const lichunYear = latestLichun ? new Date(latestLichun.moment + 8 * 3600000).getUTCFullYear() : year;
  const yearIndex = ((lichunYear - 4) % 60 + 60) % 60;
  const yearGanZhi = ganZhiFromIndex(yearIndex);
  const yearStem = yearGanZhi[0];
  const yearBranch = yearGanZhi[1];

  // 晚子时（23:00 后）按次日日柱；其余按当日。
  const dayNumber = civilDayNumber(year, month, day) + (hour >= 23 ? 1 : 0);
  const dayIndex = ((DAY_ANCHOR_INDEX + dayNumber - Math.floor(DAY_ANCHOR_UTC / 86400000)) % 60 + 60) % 60;
  const dayGanZhi = ganZhiFromIndex(dayIndex);
  const dayStem = dayGanZhi[0];
  const dayBranch = dayGanZhi[1];

  const monthIndex = currentJie.monthIndex;
  const monthGanIndex = ((STEMS.indexOf(yearStem) * 2 + 2 + monthIndex) % 10 + 10) % 10;
  const monthGanZhi = `${STEMS[monthGanIndex]}${BRANCHES[MONTH_BRANCH_ORDER[monthIndex]]}`;

  const hourBranch = BRANCHES[hourBranchIndex(hour)];
  const hourGanIndex = ((STEMS.indexOf(dayStem) * 2 + BRANCHES.indexOf(hourBranch)) % 10 + 10) % 10;
  const hourGanZhi = `${STEMS[hourGanIndex]}${hourBranch}`;
  const lunar = Solar.fromYmdHms(year, month, day, hour, minute, 0).getLunar();

  const pillars = {
    year: { gan_zhi: yearGanZhi, stem: yearGanZhi[0], branch: yearGanZhi[1], shi_shen: tenGod(dayStem, yearGanZhi[0]), hidden_stems: hiddenStemList(yearBranch), na_yin: naYinOf(yearGanZhi) },
    month: { gan_zhi: monthGanZhi, stem: monthGanZhi[0], branch: monthGanZhi[1], shi_shen: tenGod(dayStem, monthGanZhi[0]), hidden_stems: hiddenStemList(monthGanZhi[1]), na_yin: naYinOf(monthGanZhi) },
    day: { gan_zhi: dayGanZhi, stem: dayGanZhi[0], branch: dayGanZhi[1], shi_shen: "日主", hidden_stems: hiddenStemList(dayBranch), na_yin: naYinOf(dayGanZhi) },
    hour: { gan_zhi: hourGanZhi, stem: hourGanZhi[0], branch: hourGanZhi[1], shi_shen: tenGod(dayStem, hourGanZhi[0]), hidden_stems: hiddenStemList(hourBranch), na_yin: naYinOf(hourGanZhi) },
  };
  const fiveElements = buildFiveElements(pillars, dayStem);
  const strength = buildDayMasterStrength(pillars, fiveElements, dayStem);
  const xunKong = lunar.getDayXunKong();
  const shensha = buildBaziShensha({
    pillars,
    dayStem,
    yearBranch,
    dayBranch,
    xunKongByPillar: { year: xunKong, month: xunKong, day: xunKong, hour: xunKong },
  });
  return {
    solar_date: date,
    time: `${pad(hour)}:${pad(minute)}`,
    lunar_date: lunar.toString(),
    year_pillar: yearGanZhi,
    month_pillar: monthGanZhi,
    day_pillar: dayGanZhi,
    hour_pillar: hourGanZhi,
    pillars,
    day_master: dayStem,
    day_master_element: stemElement(dayStem),
    day_master_personality: STEM_PERSONALITY[dayStem] || "",
    five_elements: fiveElements,
    day_master_strength: strength,
    month_commander: `${MONTH_LABELS[monthIndex]} · ${currentJie.name}`,
    solar_term: currentJie.name,
    late_zi: hour >= 23,
    zodiac: BRANCH_ZODIAC[BRANCHES.indexOf(yearBranch)],
    note: hour >= 23 ? "晚子时按次日日柱计算；若你习惯子时不分早晚，日柱可能相差一天。" : "",
    shensha,
    cheng_gu: buildChengGu(lunar),
    da_yun: buildDaYunDetails(lunar, gender, dayStem),
    disclaimer: DISCLAIMER,
  };
}

export function buildSimplifiedBazi({ birth } = {}) {
  if (!birth || !birth.date) throw new Error("请先填写出生日期");
  let solarDate = birth.date;
  if (birth.calendar === "lunar") {
    const { year, month, day } = dateParts(birth.date);
    const solar = Lunar.fromYmd(year, month, day).getSolar();
    solarDate = `${solar.getYear()}-${pad(solar.getMonth())}-${pad(solar.getDay())}`;
  }
  const result = buildPillars({ date: solarDate, time: birth.time || "12:00", gender: birth.gender });
  return {
    ...result,
    birth_input: { calendar: birth.calendar === "lunar" ? "lunar" : "solar", date: birth.date, time: birth.time || "12:00" },
    name: String(birth.name || "").slice(0, 20),
    gender: birth.gender === "male" ? "male" : "female",
    calendar: birth.calendar === "lunar" ? "lunar" : "solar",
    engine: "简化四柱算法 v1（年柱立春 · 月柱节气 · 日柱累加 · 时柱五鼠遁）",
  };
}

function yearGanZhiFor(year) {
  return ganZhiFromIndex(((year - 4) % 60 + 60) % 60);
}

function branchLabel(branch) {
  return `${branch}${BRANCH_ELEMENTS[BRANCHES.indexOf(branch)] || ""}`;
}

/** 单人流年报告：以目标年干支与日主、日支、年支的关系组织。 */
export function buildAnnualReport({ birth, year = 2026 } = {}) {
  const bazi = buildSimplifiedBazi({ birth });
  const targetYear = Number(year) || 2026;
  const yearGz = yearGanZhiFor(targetYear);
  const yearStem = yearGz[0];
  const yearBranch = yearGz[1];
  const god = tenGod(bazi.day_master, yearStem);
  const group = tenGodGroup(god);
  const dayRelation = branchRelation(bazi.pillars.day.branch, yearBranch);
  const natalYearRelation = branchRelation(bazi.pillars.year.branch, yearBranch);
  const monthRelation = branchRelation(bazi.pillars.month.branch, yearBranch);
  const element = stemElement(yearStem);
  const dayElement = bazi.day_master_element;
  const relationToDay = element === dayElement ? "同气"
    : ELEMENT_GENERATES[element] === dayElement ? "生扶日主"
      : ELEMENT_GENERATES[dayElement] === element ? "日主所生"
        : ELEMENT_CONTROLS[dayElement] === element ? "日主所克"
          : "克日主";
  const focus = group === "比劫" ? "自我主张、同伴与竞争"
    : group === "食伤" ? "表达、创作、技艺与自由"
      : group === "财星" ? "收入、资源、务实成果"
        : group === "官杀" ? "责任、规则、职位与压力"
          : "学习、支持、资质与恢复";
  const relationNote = dayRelation.type ? `流年支${yearBranch}与日支${bazi.pillars.day.branch}${dayRelation.type}` : `流年支${yearBranch}与日支${bazi.pillars.day.branch}无明显刑冲合害`;
  const advice = group === "比劫"
    ? ["把竞争心转成可量化的个人项目，减少无谓比较", "重要合作先写清分工与边界"]
    : group === "食伤"
      ? ["把想法做成可展示的作品或流程，而不是停在讨论", "表达观点时先给结论，再给理由"]
      : group === "财星"
        ? ["把注意力放在可复利的收入与资源积累上", "大额支出先设冷静期，不用流年当投资依据"]
        : group === "官杀"
          ? ["主动梳理职责与优先级，避免同时扛太多责任", "面对规则先理解再谈突破，压力大时先恢复睡眠"]
          : ["把学习与资质积累放在年度主线", "接受帮助不等于能力不足，建立稳定的支持系统"];
  return {
    year: targetYear,
    year_gan_zhi: yearGz,
    year_element: element,
    day_master: bazi.day_master,
    day_master_element: dayElement,
    ten_god: god,
    ten_god_group: group,
    focus,
    element_relation: relationToDay,
    day_branch_relation: dayRelation,
    natal_year_relation: natalYearRelation,
    month_branch_relation: monthRelation,
    summary: `${targetYear} 年为${yearGz}年，流年天干${yearStem}${element}对日主${bazi.day_master}${dayElement}为「${god}」，主题偏向${focus}。${relationNote}。这是传统文化里的关系模型，用来提醒年度重心，不是对具体事件的预言。`,
    sections: [
      {
        title: "流年与日主",
        content: `流年天干${yearStem}${element}，对日主${bazi.day_master}${dayElement}而言是${god}（${group}），${relationToDay}。这一年的主线更适合放在${focus}上；把注意力放在可验证的行动，而不是等待某个“好运”自动发生。`,
      },
      {
        title: "地支互动",
        content: `${relationNote}；与出生年支${bazi.pillars.year.branch}${natalYearRelation.type ? `为${natalYearRelation.type}` : "无直接刑冲合害"}，与月支${bazi.pillars.month.branch}${monthRelation.type ? `为${monthRelation.type}` : "无直接刑冲合害"}。地支关系只说明节奏与摩擦点，不决定事情成败。`,
      },
      {
        title: "五行提醒",
        content: `本命五行中${bazi.five_elements.slice().sort((a, b) => b.pct - a.pct).slice(0, 2).map((item) => `${item.element}${item.pct}%`).join("、")}相对突出，日主${bazi.day_master_strength.label}。流年${element}气加入后，适合用${ELEMENT_GENERATES[dayElement]}来疏导、用${ELEMENT_CONTROLS[element]}来建立边界；具体到生活，就是安排能持续产出的项目，并保留恢复时间。`,
      },
    ],
    key_months: [
      { month: `${yearBranch}月（约 ${BRANCH_MONTH_APPROX[yearBranch] || ""}）`, note: `流年支${yearBranch}当令，主题最集中，适合推进年度主线，也注意节奏过满。` },
      { month: "子月（约 12 月）", note: `子${yearBranch === "午" ? "午相冲" : "与流年支互动"}，适合复盘、收尾与调整，不宜在情绪高点做不可逆决定。` },
      { month: `${bazi.pillars.day.branch}月`, note: "与日支同气，适合处理个人事务、休息与身体感受。" },
    ],
    advice,
    disclaimer: `${DISCLAIMER} 流年报告只描述传统干支关系，不预测具体事件。`,
  };
}

function elementRelation(a, b) {
  if (a === b) return { label: "同气", score: 6 };
  if (ELEMENT_GENERATES[a] === b) return { label: `${a}生${b}`, score: 14 };
  if (ELEMENT_GENERATES[b] === a) return { label: `${b}生${a}`, score: 14 };
  if (ELEMENT_CONTROLS[a] === b) return { label: `${a}克${b}`, score: -8 };
  return { label: `${b}克${a}`, score: -8 };
}

/** 双人合盘：只做日主、日支、年支与五行互补的结构化对照。 */
export function buildCompatibility({ birthA, birthB } = {}) {
  const a = buildSimplifiedBazi({ birth: birthA });
  const b = buildSimplifiedBazi({ birth: birthB });
  const dayElementRelation = elementRelation(a.day_master_element, b.day_master_element);
  const dayBranch = branchRelation(a.pillars.day.branch, b.pillars.day.branch);
  const yearBranch = branchRelation(a.pillars.year.branch, b.pillars.year.branch);
  const aWeak = a.five_elements.slice().sort((x, y) => x.pct - y.pct)[0];
  const bWeak = b.five_elements.slice().sort((x, y) => x.pct - y.pct)[0];
  const aStrong = a.five_elements.slice().sort((x, y) => y.pct - x.pct)[0];
  const bStrong = b.five_elements.slice().sort((x, y) => y.pct - x.pct)[0];
  const complement = (aWeak.element === bStrong.element ? 8 : 0) + (bWeak.element === aStrong.element ? 8 : 0);
  const score = Math.max(20, Math.min(96, 50 + dayElementRelation.score + dayBranch.score + Math.round(yearBranch.score * 0.6) + complement));
  const sections = [
    {
      title: "日主互动",
      content: `${a.day_master}${a.day_master_element} 与 ${b.day_master}${b.day_master_element}：${dayElementRelation.label}。${dayElementRelation.score > 0 ? "彼此的节奏比较容易互相补给，但也要保留各自的空间。" : "容易在做事方式上互相拉扯，先说清边界比强行一致更重要。"}`,
    },
    {
      title: "日支与年支",
      content: `日支 ${a.pillars.day.branch} / ${b.pillars.day.branch}：${dayBranch.type || "无明显刑冲合害"}；年支 ${a.pillars.year.branch} / ${b.pillars.year.branch}：${yearBranch.type || "无明显刑冲合害"}。合代表容易靠近，冲害刑代表需要更多沟通与边界；它们都不是关系成败的判决。`,
    },
    {
      title: "五行互补",
      content: `一方较旺的是${aStrong.element}，另一方较缺的是${bWeak.element}；${aWeak.element === bStrong.element || bWeak.element === aStrong.element ? "存在一定的互补性，适合把对方的长处用在具体事务上。" : "互补性一般，遇到分歧时更需要明确分工。"}`,
    },
  ];
  return {
    people: [
      { name: a.name || "A", day_master: a.day_master, day_element: a.day_master_element, pillars: [a.year_pillar, a.month_pillar, a.day_pillar, a.hour_pillar] },
      { name: b.name || "B", day_master: b.day_master, day_element: b.day_master_element, pillars: [b.year_pillar, b.month_pillar, b.day_pillar, b.hour_pillar] },
    ],
    score,
    level: score >= 78 ? "较高" : score >= 60 ? "中等" : "需要经营",
    sections,
    advice: [
      score >= 70 ? "把默契用在共同项目上，定期确认彼此的需求是否变化。" : "先用具体规则减少猜测：钱、时间、家务、情绪支持分别怎么分。",
      dayBranch.type === "相冲" ? "冲突时先暂停 20 分钟再谈，避免在情绪高点做关系决定。" : "保留各自的独处时间，不让亲密变成全天候捆绑。",
      "合盘只反映传统干支结构，不替你们判断要不要在一起；真实关系看沟通、边界与共同经历。",
    ],
    disclaimer: "双人合盘属于传统文化模型，仅供自我观察与沟通参考，不构成对关系、婚姻或人身选择的确定性判断。",
  };
}

export { DISCLAIMER, JIE_APPROX, MONTH_LABELS, branchLabel };
