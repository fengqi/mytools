import "./timestamp.css";
import { createDateTimePicker } from "../components/datetimepicker";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type Unit = "s" | "ms";

const unitOptions: [string, string][] = [
  ["s", "秒 (s)"],
  ["ms", "毫秒 (ms)"],
];
const timezoneOptions: [string, string][] = [
  ["Asia/Shanghai", "Asia/Shanghai"],
  ["UTC", "UTC"],
  ["Local", "本地时区"],
  ["Asia/Tokyo", "Asia/Tokyo"],
  ["America/New_York", "America/New_York"],
  ["Europe/London", "Europe/London"],
  ["Australia/Sydney", "Australia/Sydney"],
];

let activeTimer: number | undefined;
let activePickerDestroy: (() => void) | undefined;

export function cleanupTimestampTool(): void {
  if (activeTimer !== undefined) {
    window.clearInterval(activeTimer);
    activeTimer = undefined;
  }
  if (activePickerDestroy) {
    activePickerDestroy();
    activePickerDestroy = undefined;
  }
}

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

function actionButton(
  label: string,
  className = "ts-button",
  onClick?: () => void,
): HTMLButtonElement {
  const button = el("button", className, label);
  button.type = "button";
  if (onClick) button.addEventListener("click", onClick);
  return button;
}

function selectControl(options: [string, string][], value: string): HTMLSelectElement {
  const select = el("select", "ts-select");
  for (const [optionValue, label] of options) {
    const option = el("option", undefined, label);
    option.value = optionValue;
    select.append(option);
  }
  select.value = value;
  return select;
}

function field(labelText: string, control: HTMLElement): HTMLDivElement {
  const wrapper = el("div", "ts-field");
  wrapper.append(el("div", "ts-label", labelText), control);
  return wrapper;
}

function row(...controls: HTMLElement[]): HTMLDivElement {
  const wrapper = el("div", "ts-row");
  wrapper.append(...controls);
  return wrapper;
}

function bottomRow(...controls: HTMLElement[]): HTMLDivElement {
  const wrapper = row(...controls);
  wrapper.classList.add("ts-row-bottom");
  return wrapper;
}

function readonlyField(placeholder: string): HTMLInputElement {
  const input = el("input", "ts-input");
  input.type = "text";
  input.readOnly = true;
  input.placeholder = placeholder;
  return input;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const area = el("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

function makeResultTable(copyLabel: string) {
  const box = el("div", "ts-result-box");
  const head = el("div", "ts-result-head");
  const body = el("div", "ts-result-body");
  let outputs: string[] = [];
  const copyButton = actionButton(copyLabel, "ts-button", () => void copyText(outputs.join("\n")));
  head.append(el("span", undefined, "转换结果"), copyButton);
  box.append(head, body);

  function render(inputs: string[], values: string[]): void {
    outputs = values;
    body.replaceChildren();
    const header = el("div", "ts-table-row ts-table-head");
    header.append(el("div", undefined, "输入"), el("div", undefined, "输出"));
    body.append(header);
    for (let index = 0; index < inputs.length; index += 1) {
      const line = el("div", "ts-table-row");
      line.append(el("div", undefined, inputs[index] ?? ""), el("div", undefined, values[index] ?? ""));
      body.append(line);
    }
  }

  render([], []);
  return { box, render };
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function renderTimestampTool(state: AppState, id: string): DocumentFragment {
  cleanupTimestampTool();
  document.querySelector("#settings-overlay")?.replaceChildren();

  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view timestamp-view");

  const header = el("div", "tool-header");
  const back = actionButton("← 返回", "back-button", () => undefined);
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "时间戳格式化"));

  let currentUnit: Unit = "s";
  let running = true;
  let currentValue = 0;

  const nowValue = el("span", "ts-now-value", "0");
  const nowUnit = el("span", "ts-now-unit", "秒");
  const nowStatus = el("span", "ts-now-status", "已暂停");
  const toggleButton = el("button", "ts-button");
  toggleButton.type = "button";

  function tick(): void {
    const milliseconds = Date.now();
    currentValue = currentUnit === "s" ? Math.floor(milliseconds / 1000) : milliseconds;
    nowValue.textContent = String(currentValue);
  }

  function startClock(): void {
    tick();
    if (activeTimer === undefined) activeTimer = window.setInterval(tick, 1000);
  }

  function renderClockState(): void {
    toggleButton.textContent = running ? "■ 暂停" : "▶ 继续";
    toggleButton.className = running ? "ts-button danger" : "ts-button primary";
    nowStatus.classList.toggle("ts-hidden", running);
  }

  function stopClock(): void {
    cleanupTimestampTool();
  }

  toggleButton.addEventListener("click", () => {
    running = !running;
    if (running) startClock();
    else stopClock();
    renderClockState();
  });

  const nowCard = el("div", "ts-now");
  const nowMain = el("div", "ts-now-main");
  nowMain.append(el("div", "ts-now-label", "当前时间戳"), el("div", "ts-now-line"));
  const nowLine = nowMain.querySelector<HTMLElement>(".ts-now-line")!;
  nowLine.append(nowValue, nowUnit, nowStatus);
  const nowActions = el("div", "ts-now-actions");
  nowActions.append(
    actionButton("切换单位", "ts-button", () => {
      currentUnit = currentUnit === "s" ? "ms" : "s";
      nowUnit.textContent = currentUnit === "s" ? "秒" : "毫秒";
      tick();
    }),
    actionButton("复制", "ts-button", () => void copyText(nowValue.textContent ?? "")),
    toggleButton,
  );
  nowCard.append(nowMain, nowActions);

  const tabs = el("div", "ts-tabs");
  const singleTab = actionButton("单个转换", "ts-tab active");
  const batchTab = actionButton("批量转换", "ts-tab");
  tabs.append(singleTab, batchTab);
  const error = el("div", "ts-error");
  error.setAttribute("role", "alert");

  const singlePanel = el("div", "ts-panel");
  const batchPanel = el("div", "ts-panel ts-hidden");

  function setTab(tab: "single" | "batch"): void {
    singleTab.classList.toggle("active", tab === "single");
    batchTab.classList.toggle("active", tab === "batch");
    singlePanel.classList.toggle("ts-hidden", tab !== "single");
    batchPanel.classList.toggle("ts-hidden", tab !== "batch");
    error.textContent = "";
  }
  singleTab.addEventListener("click", () => setTab("single"));
  batchTab.addEventListener("click", () => setTab("batch"));

  async function call(
    action: string,
    text: string,
    options: Record<string, unknown>,
    onValue: (value: string) => void,
  ): Promise<void> {
    error.textContent = "";
    try {
      const result = await Toolbox.runTool(id, { action, text, options });
      onValue(result.text);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
  }

  // 单个转换：时间戳转日期时间
  const singleSection = el("div", "ts-section");
  singleSection.append(el("h3", "ts-section-title", "时间戳转日期时间"));
  const stampInput = el("input", "ts-input");
  stampInput.placeholder = "1795681325";
  const stampUnit = selectControl(unitOptions, "s");
  const stampZone = selectControl(timezoneOptions, "Asia/Shanghai");
  const stampResult = readonlyField("转换结果");
  let lastStampText = "";

  async function convertStamp(): Promise<void> {
    lastStampText = stampInput.value.trim();
    await call(
      "timestampToDate",
      lastStampText,
      { unit: stampUnit.value, timezone: stampZone.value },
      (value) => {
        stampResult.value = value;
      },
    );
  }

  singleSection.append(
    field("时间戳", row(stampInput, stampUnit)),
    bottomRow(
      field("时区", stampZone),
      actionButton("填入当前", "ts-button", () => {
        stampInput.value = String(currentValue);
        stampUnit.value = currentUnit;
      }),
      actionButton("转换", "ts-button primary", () => void convertStamp()),
    ),
    field("转换结果", row(stampResult, actionButton("复制", "ts-button", () => void copyText(stampResult.value)))),
  );
  stampUnit.addEventListener("change", () => {
    if (lastStampText) void convertStamp();
  });
  stampZone.addEventListener("change", () => {
    if (lastStampText) void convertStamp();
  });

  // 单个转换：日期时间转时间戳
  const dateSection = el("div", "ts-section");
  dateSection.append(el("h3", "ts-section-title", "日期时间转时间戳"));
  const dateInput = el("input", "ts-input");
  dateInput.placeholder = "2026-11-26 16:23:16";
  // 输入框内嵌日历按钮，点击弹出选择面板（保留手输能力）
  const dateWrap = el("div", "ts-input-wrap");
  const datePickButton = el("button", "ts-input-icon");
  datePickButton.type = "button";
  datePickButton.title = "选择日期时间";
  datePickButton.setAttribute("aria-label", "选择日期时间");
  datePickButton.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="12" rx="2"/><path d="M1.5 6h13M5 1v3M11 1v3"/></svg>';
  dateWrap.append(dateInput, datePickButton);
  const picker = createDateTimePicker({
    getInitial: () => dateInput.value,
    onConfirm: (text) => {
      dateInput.value = text;
      void convertDate();
    },
  });
  activePickerDestroy = picker.destroy;
  datePickButton.addEventListener("click", () => picker.toggle(dateWrap));
  const dateZone = selectControl(timezoneOptions, "Asia/Shanghai");
  const dateResult = readonlyField("转换结果");
  const dateUnit = selectControl(unitOptions, "s");
  let lastDateText = "";

  async function convertDate(): Promise<void> {
    lastDateText = dateInput.value.trim();
    await call(
      "dateToTimestamp",
      lastDateText,
      { timezone: dateZone.value, unit: dateUnit.value },
      (value) => {
        dateResult.value = value;
      },
    );
  }

  dateSection.append(
    field("日期时间", dateWrap),
    bottomRow(
      field("时区", dateZone),
      actionButton("转换", "ts-button primary", () => void convertDate()),
    ),
    field("转换结果", row(dateResult, dateUnit, actionButton("复制", "ts-button", () => void copyText(dateResult.value)))),
  );
  dateZone.addEventListener("change", () => {
    if (lastDateText) void convertDate();
  });
  dateUnit.addEventListener("change", () => {
    if (lastDateText) void convertDate();
  });

  singlePanel.append(singleSection, dateSection);

  // 批量转换：时间戳转日期时间
  const batchStampSection = el("div", "ts-section");
  batchStampSection.append(el("h3", "ts-section-title", "批量时间戳转日期时间"));
  const batchStampInput = el("textarea", "ts-textarea");
  batchStampInput.placeholder = "时间戳列表（每行一个）";
  const batchStampZone = selectControl(timezoneOptions, "Asia/Shanghai");
  const batchStampUnit = selectControl(unitOptions, "s");
  const batchStampTable = makeResultTable("复制输出列");
  let lastBatchStampText = "";

  async function convertBatchStamp(): Promise<void> {
    lastBatchStampText = batchStampInput.value;
    const inputs = splitLines(lastBatchStampText);
    await call(
      "batchTimestampToDate",
      lastBatchStampText,
      { timezone: batchStampZone.value, unit: batchStampUnit.value },
      (value) => {
        batchStampTable.render(inputs, value ? value.split("\n") : []);
      },
    );
  }

  batchStampSection.append(
    field("时间戳列表（每行一个）", batchStampInput),
    bottomRow(
      field("时区", batchStampZone),
      field("单位", batchStampUnit),
      actionButton("转换", "ts-button primary", () => void convertBatchStamp()),
    ),
    batchStampTable.box,
  );
  batchStampZone.addEventListener("change", () => {
    if (lastBatchStampText) void convertBatchStamp();
  });
  batchStampUnit.addEventListener("change", () => {
    if (lastBatchStampText) void convertBatchStamp();
  });

  // 批量转换：日期时间转时间戳
  const batchDateSection = el("div", "ts-section");
  batchDateSection.append(el("h3", "ts-section-title", "批量日期时间转时间戳"));
  const batchDateInput = el("textarea", "ts-textarea");
  batchDateInput.placeholder = "每行一个日期时间，如 2024-01-01 12:00:00";
  const batchDateZone = selectControl(timezoneOptions, "Asia/Shanghai");
  const batchDateUnit = selectControl(unitOptions, "s");
  const batchDateTable = makeResultTable("复制输出列");
  let lastBatchDateText = "";

  async function convertBatchDate(): Promise<void> {
    lastBatchDateText = batchDateInput.value;
    const inputs = splitLines(lastBatchDateText);
    await call(
      "batchDateToTimestamp",
      lastBatchDateText,
      { timezone: batchDateZone.value, unit: batchDateUnit.value },
      (value) => {
        batchDateTable.render(inputs, value ? value.split("\n") : []);
      },
    );
  }

  batchDateSection.append(
    field("日期时间列表（每行一个）", batchDateInput),
    bottomRow(
      field("时区", batchDateZone),
      field("单位", batchDateUnit),
      actionButton("转换", "ts-button primary", () => void convertBatchDate()),
    ),
    batchDateTable.box,
  );
  batchDateZone.addEventListener("change", () => {
    if (lastBatchDateText) void convertBatchDate();
  });
  batchDateUnit.addEventListener("change", () => {
    if (lastBatchDateText) void convertBatchDate();
  });

  batchPanel.append(batchStampSection, batchDateSection);

  section.append(header, nowCard, tabs, error, singlePanel, batchPanel);
  fragment.append(section);

  renderClockState();
  startClock();
  return fragment;
}
