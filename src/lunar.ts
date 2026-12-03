// 农历、二十四节气与节日文本计算，仅供节假日日历视图使用。
// 农历采用公开的 1900-2100 年压缩数据表（与 calendar.js 同源），
// 节气采用寿星公式（21 世纪 C 值 + 已知例外年份修正）。

const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x16a95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06aa0, 0x1a6c4, 0x0aae0,
  0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
  0x0d520,
];

const LUNAR_EPOCH = Date.UTC(1900, 0, 31);

const LUNAR_MONTH_NAMES = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];

const LUNAR_DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

export type LunarDate = {
  year: number;
  month: number;
  day: number;
  leap: boolean;
  monthName: string;
  dayName: string;
};

function lunarLeapMonth(year: number): number {
  return (LUNAR_INFO[year - 1900] ?? 0) & 0xf;
}

function lunarMonthDays(year: number, month: number): number {
  return ((LUNAR_INFO[year - 1900] ?? 0) & (0x10000 >> month)) !== 0 ? 30 : 29;
}

function lunarLeapDays(year: number): number {
  if (lunarLeapMonth(year) === 0) return 0;
  return ((LUNAR_INFO[year - 1900] ?? 0) & 0x10000) !== 0 ? 30 : 29;
}

function lunarYearDays(year: number): number {
  let sum = 348;
  for (let bit = 0x8000; bit > 0x8; bit >>= 1) {
    if (((LUNAR_INFO[year - 1900] ?? 0) & bit) !== 0) sum++;
  }
  return sum + lunarLeapDays(year);
}

export function solarToLunar(year: number, month: number, day: number): LunarDate {
  let offset = Math.floor((Date.UTC(year, month - 1, day) - LUNAR_EPOCH) / 86400000);
  if (offset < 0) throw new Error(`农历仅支持 1900-01-31 之后: ${year}-${month}-${day}`);

  let lunarYear = 1900;
  let temp = 0;
  for (; lunarYear < 2101 && offset > 0; lunarYear++) {
    temp = lunarYearDays(lunarYear);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    lunarYear--;
  }

  const leap = lunarLeapMonth(lunarYear);
  let isLeap = false;
  let i = 1;
  temp = 0;
  for (; i < 13 && offset > 0; i++) {
    if (leap > 0 && i === leap + 1 && !isLeap) {
      i--;
      isLeap = true;
      temp = lunarLeapDays(lunarYear);
    } else {
      temp = lunarMonthDays(lunarYear, i);
    }
    if (isLeap && i === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && i === leap + 1) {
    if (isLeap) {
      isLeap = false;
    } else {
      isLeap = true;
      i--;
    }
  }
  if (offset < 0) {
    offset += temp;
    i--;
  }

  const monthName = `${isLeap ? "闰" : ""}${LUNAR_MONTH_NAMES[i - 1]}`;
  return {
    year: lunarYear,
    month: i,
    day: offset + 1,
    leap: isLeap,
    monthName,
    dayName: LUNAR_DAY_NAMES[offset] ?? "",
  };
}

// --- 二十四节气（寿星公式，仅覆盖 21 世纪，年序按 1 月小寒起） ---

const TERM_C: [string, number][] = [
  ["小寒", 5.4055], ["大寒", 20.12], ["立春", 3.87], ["雨水", 18.73],
  ["惊蛰", 5.63], ["春分", 20.646], ["清明", 4.81], ["谷雨", 20.1],
  ["立夏", 5.52], ["小满", 21.04], ["芒种", 5.678], ["夏至", 21.37],
  ["小暑", 7.108], ["大暑", 22.83], ["立秋", 7.5], ["处暑", 23.13],
  ["白露", 7.646], ["秋分", 23.042], ["寒露", 8.318], ["霜降", 23.438],
  ["立冬", 7.438], ["小雪", 22.36], ["大雪", 7.18], ["冬至", 21.94],
];

// 已知例外年份的天数修正；其余年份按公式推算，21 世纪后半叶可能有零星误差。
const TERM_EXCEPTIONS: Record<string, Record<number, number>> = {
  小寒: { 2019: -1 },
  大寒: { 2082: 1 },
  雨水: { 2026: -1 },
};

function termDay(year: number, index: number): number {
  const entry = TERM_C[index];
  if (!entry) return 0;
  const [name, c] = entry;
  const y = year % 100;
  const leap = index < 2 ? Math.floor((y - 1) / 4) : Math.floor(y / 4);
  let value = y * 0.2422 + c - leap;
  const exceptions = TERM_EXCEPTIONS[name];
  if (exceptions && exceptions[year] !== undefined) value += exceptions[year];
  return Math.floor(value);
}

export function solarTermName(year: number, month: number, day: number): string {
  const index = (month - 1) * 2;
  for (const offset of [0, 1]) {
    const i = index + offset;
    if (termDay(year, i) === day) return TERM_C[i]?.[0] ?? "";
  }
  return "";
}

// --- 节日 ---

const SOLAR_FESTIVALS: Record<string, string> = {
  "1-1": "元旦",
  "2-14": "情人节",
  "3-8": "妇女节",
  "3-12": "植树节",
  "4-1": "愚人节",
  "5-1": "劳动节",
  "5-4": "青年节",
  "6-1": "儿童节",
  "7-1": "建党节",
  "8-1": "建军节",
  "9-10": "教师节",
  "10-1": "国庆节",
  "12-4": "宪法日",
  "12-24": "平安夜",
  "12-25": "圣诞节",
};

const LUNAR_FESTIVALS: Record<string, string> = {
  "1-1": "春节",
  "1-15": "元宵节",
  "5-5": "端午节",
  "7-7": "七夕节",
  "8-15": "中秋节",
  "9-9": "重阳节",
  "12-8": "腊八节",
};

// nth 0-based；weekday 0 = 周日。
function nthWeekdayDay(year: number, month: number, weekday: number, nth: number): number {
  const firstDay = new Date(year, month - 1, 1).getDay();
  return 1 + ((weekday - firstDay + 7) % 7) + nth * 7;
}

function shiftDay(year: number, month: number, day: number, delta: number): [number, number, number] {
  const date = new Date(year, month - 1, day + delta);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()];
}

function isLunarYearEve(year: number, month: number, day: number): boolean {
  const [y, m, d] = shiftDay(year, month, day, 1);
  const next = solarToLunar(y, m, d);
  return !next.leap && next.month === 1 && next.day === 1;
}

/** 日历格子下方的副标签：公历节日 > 固定周日节日 > 农历节日/除夕 > 节气 > 农历日。 */
export function dayLabel(year: number, month: number, day: number): string {
  const solar = SOLAR_FESTIVALS[`${month}-${day}`];
  if (solar) return solar;
  if (month === 5 && day === nthWeekdayDay(year, 5, 0, 1)) return "母亲节";
  if (month === 6 && day === nthWeekdayDay(year, 6, 0, 2)) return "父亲节";
  const lunar = solarToLunar(year, month, day);
  if (!lunar.leap) {
    const festival = LUNAR_FESTIVALS[`${lunar.month}-${lunar.day}`];
    if (festival) return festival;
    if (lunar.month === 12 && isLunarYearEve(year, month, day)) return "除夕";
  }
  const term = solarTermName(year, month, day);
  if (term) return term;
  return lunar.dayName;
}

/** ISO 周数（周一为一周开始，第一周为包含第一个星期四的那周）。 */
export function isoWeek(year: number, month: number, day: number): number {
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil((date.getTime() - yearStart) / 86400000 / 7) + 1;
}
