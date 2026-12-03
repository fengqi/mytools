// 自定义日期时间选择面板：左月历（点击年/月标题缩为宫格快速选择），
// 右侧时/分/秒滚动列，底部确定/此刻。由 timestamp 工具的日期输入框触发。
import "./datetimepicker.css";

export interface DateTimePickerOptions {
  /** 返回输入框当前文本，open 时解析初始值；解析失败用当前时间。 */
  getInitial: () => string;
  /** 点确定后回调，参数为 "YYYY-MM-DD HH:mm:ss"。 */
  onConfirm: (text: string) => void;
}

const ITEM = 28; // 时间列单项高度
const YEAR_MIN = 1900;
const YEAR_MAX = 2100;
const YEARS_PER_PAGE = 20;

const pad2 = (value: number): string => String(value).padStart(2, "0");
const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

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

function isValidDate(year: number, month: number, day: number): boolean {
  if (month < 0 || month > 11 || day < 1) return false;
  return day <= new Date(year, month + 1, 0).getDate();
}

export function createDateTimePicker(options: DateTimePickerOptions) {
  type View = "date" | "year" | "month";
  let view: View = "date";
  let openFlag = false;
  let anchor: HTMLElement | null = null;

  // year/month 是月历浏览位置；selYear/selMonth/selDay 是选中的日期（确定时使用）
  let year = 2026;
  let month = 0;
  let selYear = 2026;
  let selMonth = 0;
  let selDay = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;
  let yearPage = 0;

  const panel = el("div", "dtp-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "选择日期时间");

  function navButton(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const button = el("button", "dtp-nav-btn", label);
    button.type = "button";
    button.title = title;
    button.addEventListener("click", onClick);
    return button;
  }

  // ---- 头部（仅月历视图显示）：« ‹ 2026年 12月 › » ----
  const titleYear = el("button", "dtp-title-btn");
  titleYear.type = "button";
  titleYear.title = "选择年份";
  const titleMonth = el("button", "dtp-title-btn");
  titleMonth.type = "button";
  titleMonth.title = "选择月份";
  titleYear.addEventListener("click", () => {
    view = "year";
    yearPage = clamp(Math.floor((year - YEAR_MIN) / YEARS_PER_PAGE), 0, Math.floor((YEAR_MAX - YEAR_MIN - YEARS_PER_PAGE + 1) / YEARS_PER_PAGE));
    renderAll();
  });
  titleMonth.addEventListener("click", () => {
    view = "month";
    renderAll();
  });

  const header = el("div", "dtp-header");
  const navLeft = el("div", "dtp-nav-group");
  const navRight = el("div", "dtp-nav-group");
  const title = el("div", "dtp-title");
  title.append(titleYear, titleMonth);

  function shiftMonth(delta: number): void {
    month += delta;
    if (month < 0) {
      month = 11;
      year -= 1;
    } else if (month > 11) {
      month = 0;
      year += 1;
    }
    renderDate();
  }
  navLeft.append(
    navButton("«", "上一年", () => {
      year -= 1;
      renderDate();
    }),
    navButton("‹", "上一月", () => shiftMonth(-1)),
  );
  navRight.append(
    navButton("›", "下一月", () => shiftMonth(1)),
    navButton("»", "下一年", () => {
      year += 1;
      renderDate();
    }),
  );
  header.append(navLeft, title, navRight);

  // ---- 月历视图 ----
  const dateView = el("div", "dtp-date-view");
  const calHead = el("div", "dtp-cal-head");
  for (const name of ["一", "二", "三", "四", "五", "六", "日"]) {
    calHead.append(el("div", "dtp-cal-dow", name));
  }
  const calGrid = el("div", "dtp-cal-grid");
  const calendar = el("div", "dtp-calendar");
  calendar.append(calHead, calGrid);

  // ---- 时/分/秒滚动列 ----
  function buildColumn(count: number, value: number, visibleItems: number) {
    const wrap = el("div", "dtp-col");
    const visibleHeight = visibleItems * ITEM;
    const padPx = (visibleHeight - ITEM) / 2;
    const padTop = el("div", "dtp-col-pad");
    const padBottom = el("div", "dtp-col-pad");
    padTop.style.height = `${padPx}px`;
    padBottom.style.height = `${padPx}px`;
    wrap.append(padTop);
    const items: HTMLDivElement[] = [];
    for (let i = 0; i < count; i += 1) {
      const item = el("div", "dtp-col-item", pad2(i));
      item.dataset.index = String(i);
      items.push(item);
      wrap.append(item);
    }
    wrap.append(padBottom);

    // item i 居中时 scrollTop === i * ITEM（上下 padding 各 (可视高-单项高)/2 抵消）
    const indexAt = (): number => clamp(Math.round(wrap.scrollTop / ITEM), 0, count - 1);
    const paint = (): void => {
      const selected = indexAt();
      for (let i = 0; i < items.length; i += 1) {
        items[i]?.classList.toggle("selected", i === selected);
      }
    };
    wrap.addEventListener("scroll", () => requestAnimationFrame(paint), { passive: true });
    wrap.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>(".dtp-col-item");
      if (!target) return;
      wrap.scrollTo({ top: Number(target.dataset.index) * ITEM, behavior: "smooth" });
    });

    return {
      wrap,
      get: indexAt,
      set: (value: number): void => {
        wrap.scrollTop = clamp(value, 0, count - 1) * ITEM;
        requestAnimationFrame(paint);
      },
    };
  }

  const timeCols = [
    buildColumn(24, hour, 8),
    buildColumn(60, minute, 8),
    buildColumn(60, second, 8),
  ] as const;
  const [hourCol, minuteCol, secondCol] = timeCols;
  const times = el("div", "dtp-times");
  for (const col of timeCols) times.append(col.wrap);

  dateView.append(calendar, times);

  // ---- 年份宫格视图 ----
  const yearViewEl = el("div", "dtp-grid-view");
  const yearHead = el("div", "dtp-grid-head");
  const yearLabel = el("span", "dtp-grid-label");
  const yearGrid = el("div", "dtp-year-grid");
  yearHead.append(
    navButton("‹", "往前二十年", () => {
      if (yearPage > 0) {
        yearPage -= 1;
        renderYear();
      }
    }),
    yearLabel,
    navButton("›", "往后二十年", () => {
      const maxPage = Math.floor((YEAR_MAX - YEAR_MIN - YEARS_PER_PAGE + 1) / YEARS_PER_PAGE);
      if (yearPage < maxPage) {
        yearPage += 1;
        renderYear();
      }
    }),
  );
  yearViewEl.append(yearHead, yearGrid);

  // ---- 月份宫格视图 ----
  const monthViewEl = el("div", "dtp-grid-view");
  const monthHead = el("div", "dtp-grid-head");
  const monthLabel = el("span", "dtp-grid-label");
  const monthGrid = el("div", "dtp-month-grid");
  monthHead.append(monthLabel);
  monthViewEl.append(monthHead, monthGrid);

  // ---- 底部 ----
  const footer = el("div", "dtp-footer");
  const nowButton = el("button", "dtp-now", "此刻");
  nowButton.type = "button";
  nowButton.addEventListener("click", () => {
    const now = new Date();
    selYear = year = now.getFullYear();
    selMonth = month = now.getMonth();
    selDay = now.getDate();
    hour = now.getHours();
    minute = now.getMinutes();
    second = now.getSeconds();
    view = "date";
    renderAll();
    syncTimeColumns();
  });
  const confirmButton = el("button", "dtp-confirm", "确 定");
  confirmButton.type = "button";
  confirmButton.addEventListener("click", () => {
    const text = `${selYear}-${pad2(selMonth + 1)}-${pad2(selDay)} ${pad2(hourCol.get())}:${pad2(minuteCol.get())}:${pad2(secondCol.get())}`;
    close();
    options.onConfirm(text);
  });
  footer.append(nowButton, confirmButton);

  panel.append(header, dateView, yearViewEl, monthViewEl, footer);

  // ---- 渲染 ----
  function renderDate(): void {
    titleYear.textContent = `${year}年`;
    titleMonth.textContent = `${month + 1}月`;
    calGrid.replaceChildren();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7; // 周一起始
    const start = new Date(year, month, 1 - offset);
    const today = new Date();
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const cell = el("button", "dtp-day", String(d.getDate()));
      cell.type = "button";
      if (d.getMonth() !== month) cell.classList.add("muted");
      if (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate()
      ) {
        cell.classList.add("today");
      }
      if (
        d.getFullYear() === selYear &&
        d.getMonth() === selMonth &&
        d.getDate() === selDay
      ) {
        cell.classList.add("selected");
      }
      cell.addEventListener("click", () => {
        selYear = d.getFullYear();
        selMonth = d.getMonth();
        selDay = d.getDate();
        year = selYear;
        month = selMonth;
        renderDate();
      });
      calGrid.append(cell);
    }
  }

  function renderYear(): void {
    const start = YEAR_MIN + yearPage * YEARS_PER_PAGE;
    yearLabel.textContent = `${start} – ${start + YEARS_PER_PAGE - 1}`;
    yearGrid.replaceChildren();
    for (let y = start; y < start + YEARS_PER_PAGE; y += 1) {
      const cell = el("button", "dtp-grid-cell", String(y));
      cell.type = "button";
      if (y === year) cell.classList.add("current");
      cell.addEventListener("click", () => {
        year = y;
        view = "date";
        renderAll();
      });
      yearGrid.append(cell);
    }
  }

  function renderMonth(): void {
    monthLabel.textContent = `${year}年`;
    monthGrid.replaceChildren();
    for (let m = 0; m < 12; m += 1) {
      const cell = el("button", "dtp-grid-cell", `${m + 1}月`);
      cell.type = "button";
      if (m === month) cell.classList.add("current");
      cell.addEventListener("click", () => {
        month = m;
        view = "date";
        renderAll();
      });
      monthGrid.append(cell);
    }
  }

  function syncTimeColumns(): void {
    hourCol.set(hour);
    minuteCol.set(minute);
    secondCol.set(second);
  }

  function renderAll(): void {
    header.classList.toggle("dtp-hidden", view !== "date");
    dateView.classList.toggle("dtp-hidden", view !== "date");
    yearViewEl.classList.toggle("dtp-hidden", view !== "year");
    monthViewEl.classList.toggle("dtp-hidden", view !== "month");
    if (view === "date") renderDate();
    else if (view === "year") renderYear();
    else renderMonth();
  }

  // ---- 打开 / 关闭 ----
  function parseInitial(text: string): boolean {
    const match = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*$/.exec(text);
    if (!match) return false;
    const y = Number(match[1]);
    const mo = Number(match[2]) - 1;
    const d = Number(match[3]);
    const h = Number(match[4]);
    const mi = Number(match[5]);
    const s = match[6] ? Number(match[6]) : 0;
    if (y < YEAR_MIN || y > YEAR_MAX) return false;
    if (mo < 0 || mo > 11 || h > 23 || mi > 59 || s > 59) return false;
    if (!isValidDate(y, mo, d)) return false;
    selYear = year = y;
    selMonth = month = mo;
    selDay = d;
    hour = h;
    minute = mi;
    second = s;
    return true;
  }

  function position(anchorEl: HTMLElement): void {
    const rect = anchorEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const panelWidth = panel.offsetWidth;
    const panelHeight = panel.offsetHeight;
    let left = rect.right - panelWidth;
    left = clamp(left, 8, viewportWidth - panelWidth - 8);
    let top = rect.bottom + 6;
    if (top + panelHeight > viewportHeight - 8) top = rect.top - panelHeight - 6;
    top = Math.max(8, top);
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  }

  function onDocPointer(event: PointerEvent): void {
    const target = event.target as Node | null;
    if (!target) return;
    if (panel.contains(target)) return;
    if (anchor && anchor.contains(target)) return;
    close();
  }

  function onDocKey(event: KeyboardEvent): void {
    if (event.key === "Escape" && openFlag) {
      event.stopPropagation();
      close();
    }
  }

  function openAt(anchorEl: HTMLElement): void {
    if (openFlag) return;
    if (!parseInitial(options.getInitial())) {
      const now = new Date();
      selYear = year = now.getFullYear();
      selMonth = month = now.getMonth();
      selDay = now.getDate();
      hour = now.getHours();
      minute = now.getMinutes();
      second = now.getSeconds();
    }
    anchor = anchorEl;
    openFlag = true;
    view = "date";
    panel.classList.add("dtp-open");
    document.body.append(panel);
    renderAll();
    position(anchorEl);
    syncTimeColumns();
    document.addEventListener("pointerdown", onDocPointer, true);
    document.addEventListener("keydown", onDocKey, true);
  }

  function close(): void {
    if (!openFlag) return;
    openFlag = false;
    anchor = null;
    panel.classList.remove("dtp-open");
    panel.remove();
    document.removeEventListener("pointerdown", onDocPointer, true);
    document.removeEventListener("keydown", onDocKey, true);
  }

  return {
    toggle(anchorEl: HTMLElement): void {
      if (openFlag) close();
      else openAt(anchorEl);
    },
    destroy(): void {
      close();
    },
  };
}
