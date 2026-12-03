import "./holidaycalendar.css";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

// --- 农历、二十四节气与节日文本计算 ---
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

type LunarDate = {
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

function solarToLunar(year: number, month: number, day: number): LunarDate {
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

function solarTermName(year: number, month: number, day: number): string {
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
function dayLabel(year: number, month: number, day: number): string {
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
function isoWeek(year: number, month: number, day: number): number {
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil((date.getTime() - yearStart) / 86400000 / 7) + 1;
}

type HolidayDay = {
  name: string;
  date: string;
  isOffDay: boolean;
};

type HolidayOutput = {
  year: number;
  days: HolidayDay[];
};

type DropdownOption = { value: string; label: string };

type Dropdown = {
  root: HTMLElement;
  setLabel: (label: string) => void;
  setOptions: (options: DropdownOption[]) => void;
  setSelected: (value: string) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

const WEEK_HEADERS = ["一", "二", "三", "四", "五", "六", "日"];

export function renderHolidayCalendarTool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view");

  const header = el("div", "tool-header");
  const back = el("button", "back-button", "← 返回");
  back.type = "button";
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "节假日日历"));

  const intro = el(
    "div",
    "tool-intro",
    "月历视图，含农历、节气与节日；法定放假/调休安排来自 holiday-cn 开源数据",
  );

  // --- 视图状态 ---
  const now = new Date();
  const currentYear = now.getFullYear();
  const minYear = currentYear - 5;
  const maxYear = currentYear + 1;
  let viewYear = currentYear;
  let viewMonth = now.getMonth() + 1;
  // 默认选中当天，详情面板随之展开。
  let selectedDate: string | null = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const todayKey = selectedDate;

  // --- 假日数据（按年缓存，拉取失败静默降级为无角标） ---
  const holidayCache = new Map<number, HolidayDay[]>();
  const failedYears = new Set<number>();
  const loadingYears = new Set<number>();
  let disposed = false;

  // 假期下拉当前选中的假期名（用于菜单高亮）。
  let pickedHoliday: string | null = null;

  const holidayDropdown = createDropdown((value) => {
    const first = firstOffDay(viewYear, value);
    if (!first) return;
    pickedHoliday = value;
    const [yStr, mStr, dStr] = first.split("-");
    viewYear = Number(yStr);
    viewMonth = Number(mStr);
    selectedDate = first;
    renderAll();
  });
  holidayDropdown.setLabel("假期");
  const yearDropdown = createDropdown((value) => {
    viewYear = Number(value);
    // 保留选中日期（详情常驻，网格尺寸不跳变）；假期列表按年变化，清除假期高亮。
    pickedHoliday = null;
    holidayDropdown.setLabel("假期");
    renderAll();
  });
  const monthDropdown = createDropdown((value) => {
    viewMonth = Number(value);
    renderAll();
  });
  monthDropdown.root.classList.add("cal-select-month");
  yearDropdown.setOptions(
    Array.from({ length: maxYear - minYear + 1 }, (_, i) => ({
      value: String(minYear + i),
      label: `${minYear + i}年`,
    })),
  );
  monthDropdown.setOptions(
    Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}月` })),
  );

  // --- 工具栏 ---
  const toolbar = el("div", "cal-toolbar");
  const prevButton = el("button", "cal-nav", "<");
  prevButton.type = "button";
  prevButton.setAttribute("aria-label", "上一个月");
  const nextButton = el("button", "cal-nav", ">");
  nextButton.type = "button";
  nextButton.setAttribute("aria-label", "下一个月");
  // < 月份 > 贴成一组，"今天"靠右。
  const monthGroup = el("div", "cal-month-group");
  const spacer = el("div", "cal-toolbar-spacer");
  const todayButton = el("button", "cal-today", "今天");
  todayButton.type = "button";
  monthGroup.append(prevButton, monthDropdown.root, nextButton);
  toolbar.append(holidayDropdown.root, yearDropdown.root, monthGroup, spacer, todayButton);

  // --- 月网格 ---
  const grid = el("div", "cal-grid");
  grid.setAttribute("role", "grid");

  prevButton.addEventListener("click", () => stepMonth(-1));
  nextButton.addEventListener("click", () => stepMonth(1));
  todayButton.addEventListener("click", () => {
    viewYear = currentYear;
    viewMonth = now.getMonth() + 1;
    // 回到当天并选中，详情面板展开。
    selectedDate = todayKey;
    holidayDropdown.setLabel("假期");
    renderAll();
    fitCells();
  });

  function stepMonth(delta: number): void {
    const index = viewYear * 12 + (viewMonth - 1) + delta;
    const minIndex = minYear * 12;
    const maxIndex = maxYear * 12 + 11;
    if (index < minIndex || index > maxIndex) return;
    const newYear = Math.floor(index / 12);
    if (newYear !== viewYear) {
      pickedHoliday = null;
      holidayDropdown.setLabel("假期");
    }
    viewYear = newYear;
    viewMonth = (index % 12) + 1;
    // 保留选中日期：详情常驻，网格尺寸翻月时不跳变。
    renderAll();
  }

  // --- 假日数据加载 ---

  function ensureHolidays(years: number[]): void {
    for (const year of years) {
      if (holidayCache.has(year) || failedYears.has(year) || loadingYears.has(year)) continue;
      loadingYears.add(year);
      Toolbox.runTool(id, { action: "holidays", text: "", options: { year } })
        .then((result) => {
          const data = JSON.parse(result.text) as HolidayOutput;
          holidayCache.set(data.year, data.days);
        })
        .catch(() => {
          failedYears.add(year);
        })
        .finally(() => {
          loadingYears.delete(year);
          if (disposed) return;
          refreshHolidayOptions();
          renderGrid();
          renderDetail();
        });
    }
  }

  function refreshHolidayOptions(): void {
    const days = holidayCache.get(viewYear);
    if (!days) {
      holidayDropdown.setOptions([]);
      return;
    }
    // 按 name 分组，取每个假期的第一个休息日，按日期排序。
    const firstDays = new Map<string, string>();
    for (const day of days) {
      if (!day.isOffDay) continue;
      const existing = firstDays.get(day.name);
      if (!existing || day.date < existing) firstDays.set(day.name, day.date);
    }
    const options = [...firstDays.entries()]
      .sort((a, b) => (a[1] < b[1] ? -1 : 1))
      .map(([name]) => ({ value: name, label: name }));
    holidayDropdown.setOptions(options);
  }

  function firstOffDay(year: number, name: string): string | null {
    const days = holidayCache.get(year);
    if (!days) return null;
    let first: string | null = null;
    for (const day of days) {
      if (day.name !== name || !day.isOffDay) continue;
      if (!first || day.date < first) first = day.date;
    }
    return first;
  }

  function holidayByDate(years: number[]): Map<string, HolidayDay> {
    const map = new Map<string, HolidayDay>();
    for (const year of years) {
      for (const day of holidayCache.get(year) ?? []) map.set(day.date, day);
    }
    return map;
  }

  // --- 渲染 ---

  function renderAll(): void {
    refreshDropdownLabels();
    refreshHolidayOptions();
    renderGrid();
    renderDetail();
  }

  function refreshDropdownLabels(): void {
    yearDropdown.setLabel(`${viewYear}年`);
    monthDropdown.setLabel(`${viewMonth}月`);
    yearDropdown.setSelected(String(viewYear));
    monthDropdown.setSelected(String(viewMonth));
    holidayDropdown.setSelected(pickedHoliday ?? "");
    prevButton.disabled = viewYear * 12 + (viewMonth - 1) - 1 < minYear * 12;
    nextButton.disabled = viewYear * 12 + (viewMonth - 1) + 1 > maxYear * 12 + 11;
  }

  function renderGrid(): void {
    grid.replaceChildren();
    for (const [index, label] of WEEK_HEADERS.entries()) {
      grid.append(el("div", index >= 5 ? "cal-head weekend" : "cal-head", label));
    }
    grid.append(el("div", "cal-head cal-head-week", "周"));

    const shift = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;
    const years = new Set<number>([viewYear]);
    if (viewMonth === 1) years.add(viewYear - 1);
    if (viewMonth === 12) years.add(viewYear + 1);
    // 跨月涉及的年份也要拉取假日数据，数据到达后 finalize 会重绘。
    ensureHolidays([...years]);
    const holidays = holidayByDate([...years]);

    for (let cell = 0; cell < 42; cell++) {
      const date = new Date(viewYear, viewMonth - 1, 1 - shift + cell);
      const y = date.getFullYear();
      const m = date.getMonth() + 1;
      const d = date.getDate();
      const key = dateKey(y, m, d);
      const weekday = (date.getDay() + 6) % 7;

      const cellNode = el("div", "cal-cell");
      cellNode.setAttribute("role", "gridcell");
      if (m !== viewMonth) cellNode.classList.add("other-month");
      if (weekday >= 5) cellNode.classList.add("weekend");
      const holiday = holidays.get(key);
      if (holiday?.isOffDay) cellNode.classList.add("off");
      if (key === todayKey) cellNode.classList.add("today");
      if (selectedDate === key) cellNode.classList.add("selected");

      cellNode.append(el("div", "cal-day-num", String(d)));
      cellNode.append(el("div", "cal-day-sub", dayLabel(y, m, d)));

      if (holiday?.isOffDay) {
        cellNode.append(el("div", "cal-badge" + (key === todayKey ? " cal-badge-left" : ""), "休"));
      } else if (holiday && !holiday.isOffDay) {
        cellNode.append(el("div", "cal-badge cal-badge-work", "班"));
      }
      if (key === todayKey) {
        cellNode.append(el("div", "cal-badge cal-badge-today", "今"));
      }

      const lunar = solarToLunar(y, m, d);
      cellNode.title = `${y}年${m}月${d}日 星期${WEEK_HEADERS[weekday]} · 农历${lunar.leap ? "闰" : ""}${lunar.monthName}${lunar.dayName}`;
      cellNode.addEventListener("click", () => {
        if (m !== viewMonth) {
          // 跨月日期：跳到对应月份并聚焦该日，完整展示所在月。
          viewYear = y;
          viewMonth = m;
          selectedDate = key;
          renderAll();
          fitCells();
          return;
        }
        // 重复点击同一日期保持选中，蓝框不消失。
        selectedDate = key;
        renderGrid();
        renderDetail();
        fitCells();
      });
      grid.append(cellNode);

      // 每周行末显示 ISO 周数（以该行周一所属周为准）。
      if (cell % 7 === 6) {
        const monday = new Date(y, m - 1, d - 6);
        grid.append(el("div", "cal-week-num", String(isoWeek(monday.getFullYear(), monday.getMonth() + 1, monday.getDate()))));
      }
    }
  }

  // --- 详情面板（点击日期后显示） ---

  const detail = el("div", "cal-detail");
  detail.hidden = true;

  /** 一个假期在一年内的连续休息日区间（first/last 为 YYYY-MM-DD）。 */
  type HolidayGroup = { name: string; first: string; last: string };

  function holidayGroups(year: number): HolidayGroup[] {
    const days = holidayCache.get(year);
    if (!days) return [];
    const spans = new Map<string, { first: string; last: string }>();
    for (const day of days) {
      if (!day.isOffDay) continue;
      const span = spans.get(day.name);
      if (!span) {
        spans.set(day.name, { first: day.date, last: day.date });
      } else {
        if (day.date < span.first) span.first = day.date;
        if (day.date > span.last) span.last = day.date;
      }
    }
    return [...spans.entries()].map(([name, span]) => ({ name, ...span }));
  }

  function utcDays(key: string): number {
    const [yStr, mStr, dStr] = key.split("-");
    return Math.floor(Date.UTC(Number(yStr), Number(mStr || 1) - 1, Number(dStr || 1)) / 86400000);
  }

  /** 选中日期相对最近假期的文案；数据未到时提示加载。 */
  function countdownInfo(selected: string): string {
    const [yStr] = selected.split("-");
    const year = Number(yStr);
    const loaded = (y: number) => holidayCache.has(y) || failedYears.has(y);
    if (!loaded(year) || !loaded(year + 1)) return "假期数据加载中…";

    const target = utcDays(selected);
    const groups = [...holidayGroups(year), ...holidayGroups(year + 1)];
    for (const group of groups) {
      if (selected >= group.first && selected <= group.last) {
        const nth = utcDays(group.first) - target + 1;
        return `正值 ${group.first.slice(0, 4)}年${group.name} 假期第 ${nth} 天`;
      }
    }
    const upcoming = groups
      .filter((group) => group.first > selected)
      .sort((a, b) => (a.first < b.first ? -1 : 1))[0];
    if (!upcoming) return "暂无后续假期安排";
    const diff = utcDays(upcoming.first) - target;
    return `距离 ${upcoming.first.slice(0, 4)}年${upcoming.name} 还有${diff}天`;
  }

  function renderDetail(): void {
    detail.replaceChildren();
    if (!selectedDate) {
      detail.hidden = true;
      fitCells();
      return;
    }
    detail.hidden = false;
    const [yStr, mStr, dStr] = selectedDate.split("-");
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);

    // 摘要：公历 + 星期 + 农历。
    const weekday = (new Date(year, month - 1, day).getDay() + 6) % 7;
    const lunar = solarToLunar(year, month, day);
    detail.append(
      el(
        "div",
        "cal-detail-date",
        `${month}月${day}日 星期${WEEK_HEADERS[weekday]} · 农历${lunar.leap ? "闰" : ""}${lunar.monthName}${lunar.dayName}`,
      ),
    );

    // 最近假期倒计时。
    ensureHolidays([year, year + 1]);
    detail.append(el("div", "cal-detail-row cal-detail-countdown", `⏰ ${countdownInfo(selectedDate)}`));
    fitCells();
  }

  // --- 尺寸自适应：格子边长按容器宽高收敛，保证工具栏/网格/详情一屏完整可见 ---

  // 网格 + 详情的容器：通栏宽度，网格居中、详情左右顶满。
  const body = el("div", "cal-body");
  body.append(grid, detail);

  const resizeObserver = new ResizeObserver(() => fitCells());
  resizeObserver.observe(section); // 挂载并首次布局后触发，观察容器在首次 fit 时补上
  let containerObserved = false;
  // 挂载初期布局（侧栏宽度等）可能未稳定，短时间内逐帧重算直至收敛。
  let fitDeadline = performance.now() + 600;

  function applyCellSize(cell: number): void {
    grid.style.setProperty("--cal-cell", `${cell}px`);
    // 工具栏与详情面板都与日期区域同宽：「今天」贴日历右缘，详情不超出日历。
    // 宽度取网格实际渲染宽度（格子含小数，取整会差几像素）。
    const gridW = grid.getBoundingClientRect().width;
    toolbar.style.width = `${gridW}px`;
    detail.style.width = `${gridW}px`;
  }

  /** 容器可用高度减去当前实际占用（头部/网格/详情/页边距）后的剩余空间。 */
  function freeHeight(container: HTMLElement, cs: CSSStyleDeclaration): number {
    const contTop = container.getBoundingClientRect().top + parseFloat(cs.paddingTop);
    const contBottom = container.getBoundingClientRect().bottom - parseFloat(cs.paddingBottom);
    const used = body.getBoundingClientRect().bottom - contTop;
    return contBottom - contTop - used - (parseFloat(getComputedStyle(section).marginBottom) || 0);
  }

  function fitCells(): void {
    const container = section.parentElement;
    if (!container || !section.isConnected) return;
    if (!containerObserved) {
      containerObserved = true;
      resizeObserver.observe(container);
      // 单工具视图独占一屏，去掉列表页的 margin-bottom，把空间留给日历。
      section.style.marginBottom = "0px";
    }
    const cs = getComputedStyle(container);
    const availW = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = container.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (availW <= 0 || availH <= 0) return;

    const above = body.getBoundingClientRect().top - section.getBoundingClientRect().top;
    const headH = grid.querySelector(".cal-head")?.getBoundingClientRect().height ?? 30;
    const gaps = 6 * 4; // 表头 + 6 行周，共 7 行之间的 gap

    const byH = (availH - above - headH - gaps) / 6;
    if (!Number.isFinite(byH) || byH <= 0) return;
    let cell = Math.max(44, Math.min(130, Math.floor(Math.min(byH, (availW - 44 - gaps) / 7))));
    applyCellSize(cell);
    if (performance.now() < fitDeadline) requestAnimationFrame(fitCells);

    // 迭代收敛：每 +1px 格子网格高约 +6px，用实测剩余空间微调，吃掉底部留白；
    // 同时按当前容器宽度钳制，防止挂载初期测得的 availW 失效后网格横向溢出。
    const capW = Math.floor((availW - 44 - gaps) / 7);
    for (let round = 0; round < 3; round++) {
      const slack = freeHeight(container, cs);
      const step = slack < 0 ? Math.floor(slack / 6) : Math.trunc(slack / 6);
      if (step === 0) break;
      const next = Math.max(44, Math.min(130, capW, cell + step));
      if (next === cell) break;
      cell = next;
      applyCellSize(cell);
    }
  }


  // --- 下拉组件（假期 / 年份 / 月份共用） ---

  function createDropdown(onPick: (value: string) => void): Dropdown {
    const root = el("div", "cal-select");
    const button = el("button", "cal-select-button");
    button.type = "button";
    const label = el("span", "cal-select-label", "");
    // SVG chevron：展开时旋转成 ^（文字 ▾ 在小字号下会渲染成一个点）。
    const arrow = el("span", "cal-select-arrow");
    arrow.innerHTML =
      '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">' +
      '<path d="M2 3.5 L5 6.5 L8 3.5" fill="none" stroke="currentColor" stroke-width="1.4' +
      '" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    button.append(label, arrow);
    const menu = el("div", "cal-menu");
    root.append(button, menu);

    button.addEventListener("click", () => {
      const willOpen = !root.classList.contains("open");
      closeMenus();
      if (willOpen) {
        root.classList.add("open");
        menu.querySelector(".cal-option.selected")?.scrollIntoView({ block: "nearest" });
      }
    });

    const syncSelected = (value: string): void => {
      for (const item of [...menu.children]) {
        if (!(item instanceof HTMLElement)) continue;
        item.classList.toggle("selected", item.dataset.value === value);
      }
    };

    return {
      root,
      setLabel: (text) => {
        label.textContent = text;
      },
      setOptions: (options) => {
        menu.replaceChildren();
        if (options.length === 0) {
          const empty = el("div", "cal-option cal-option-empty", "暂无假期数据");
          menu.append(empty);
          return;
        }
        for (const option of options) {
          const item = el("div", "cal-option", option.label);
          item.dataset.value = option.value;
          item.addEventListener("click", () => {
            root.classList.remove("open");
            label.textContent = option.label;
            syncSelected(option.value);
            onPick(option.value);
          });
          menu.append(item);
        }
      },
      setSelected: syncSelected,
    };
  }

  const dropdownRoots = [holidayDropdown.root, yearDropdown.root, monthDropdown.root];
  function closeMenus(): void {
    for (const root of dropdownRoots) root.classList.remove("open");
  }
  const onDocPointerDown = (event: PointerEvent): void => {
    const target = event.target;
    if (target instanceof Element && !dropdownRoots.some((root) => root.contains(target))) {
      closeMenus();
    }
  };
  document.addEventListener("pointerdown", onDocPointerDown);

  renderAll();
  ensureHolidays([viewYear]);

  // 注册清理：main.ts 在离开视图时调用。
  activeCleanup = () => {
    disposed = true;
    resizeObserver.disconnect();
    document.removeEventListener("pointerdown", onDocPointerDown);
  };

  section.append(header, intro, toolbar, body);
  fragment.append(section);
  return fragment;
}

// cleanup 由 main.ts 在离开视图时调用（模块级引用指向最近一次渲染的实例）。
let activeCleanup: (() => void) | null = null;

export function cleanupHolidayCalendarTool(): void {
  activeCleanup?.();
  activeCleanup = null;
}
