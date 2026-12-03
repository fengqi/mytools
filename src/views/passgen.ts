import "./passgen.css";
import { showToast } from "../components/toast";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type PassGenSettings = {
  length: number;
  upper: boolean;
  lower: boolean;
  digit: boolean;
  symbol: boolean;
  minDigits: number;
  minSymbols: number;
  avoidAmbiguous: boolean;
};

const defaults: PassGenSettings = {
  length: 12,
  upper: true,
  lower: true,
  digit: true,
  symbol: true,
  minDigits: 2,
  minSymbols: 2,
  avoidAmbiguous: true,
};

const MIN_LENGTH = 6;
const MAX_LENGTH = 128;
const HISTORY_LIMIT = 10;
const TINT_COUNT = 5;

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

function boolValue(raw: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = raw[key];
  return typeof value === "boolean" ? value : fallback;
}

function numberValue(raw: Record<string, unknown>, key: string, fallback: number): number {
  const value = raw[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readSettings(raw: Record<string, unknown>): PassGenSettings {
  return {
    length: numberValue(raw, "length", defaults.length),
    upper: boolValue(raw, "upper", defaults.upper),
    lower: boolValue(raw, "lower", defaults.lower),
    digit: boolValue(raw, "digit", defaults.digit),
    symbol: boolValue(raw, "symbol", defaults.symbol),
    minDigits: numberValue(raw, "minDigits", defaults.minDigits),
    minSymbols: numberValue(raw, "minSymbols", defaults.minSymbols),
    avoidAmbiguous: boolValue(raw, "avoidAmbiguous", defaults.avoidAmbiguous),
  };
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

// stepperControl wraps a number input with persistent ▲/▼ buttons on the
// right edge; clicking steps ±1 within [getMin(), getMax()].
function stepperControl(
  input: HTMLInputElement,
  getMin: () => number,
  getMax: () => number,
  onChange: (value: number) => void,
): HTMLDivElement {
  const wrapper = el("div", "pg-stepper");
  const buttons = el("div", "pg-stepper-btns");
  const step = (delta: number): void => {
    const current = clampInt(Number(input.value), getMin(), getMax());
    const next = clampInt(current + delta, getMin(), getMax());
    input.value = String(next);
    onChange(next);
  };
  const up = el("button", "pg-stepper-btn", "▲");
  up.type = "button";
  up.title = "加 1";
  up.addEventListener("click", () => step(1));
  const down = el("button", "pg-stepper-btn", "▼");
  down.type = "button";
  down.title = "减 1";
  down.addEventListener("click", () => step(-1));
  buttons.append(up, down);
  wrapper.append(input, buttons);
  return wrapper;
}

function regenerateIcon(): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M12 4a8 8 0 0 1 7.4 5M12 20a8 8 0 0 1-7.4-5m14.8 0a8 8 0 0 1-1.2 2.4M4.6 8.6A8 8 0 0 1 6.6 6.2M19.4 9v-4M19.4 9h-4M4.6 15v4M4.6 15h4",
  );
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  return svg;
}

function copyIcon(): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  rect.setAttribute("x", "9");
  rect.setAttribute("y", "9");
  rect.setAttribute("width", "11");
  rect.setAttribute("height", "11");
  rect.setAttribute("rx", "2");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5",
  );
  for (const node of [rect, path]) {
    node.setAttribute("fill", "none");
    node.setAttribute("stroke", "currentColor");
    node.setAttribute("stroke-width", "1.8");
    node.setAttribute("stroke-linecap", "round");
    svg.append(node);
  }
  return svg;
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

// renderPassword splits the password into colored spans: symbols red,
// digits blue, other characters use the normal text color.
function renderPassword(target: HTMLElement, password: string): void {
  target.replaceChildren();
  for (const char of password) {
    const span = el("span", undefined, char);
    if (/^[0-9]$/.test(char)) span.className = "pg-char-digit";
    else if (/^[!@#$%^&*]$/.test(char)) span.className = "pg-char-symbol";
    target.append(span);
  }
}

export function renderPassGenTool(state: AppState, id: string): DocumentFragment {
  document.querySelector("#settings-overlay")?.replaceChildren();

  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view passgen-view");

  const header = el("div", "tool-header");
  const back = el("button", "back-button", "← 返回");
  back.type = "button";
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "密码生成器"));

  const intro = el("div", "tool-intro", "生成随机密码，调整下方配置会立即重新生成");

  // 顶部密码卡片
  const card = el("div", "pg-card");
  const passwordText = el("div", "pg-password");
  const actions = el("div", "pg-actions");
  const error = el("div", "pg-error");
  error.setAttribute("role", "alert");

  const regenerateButton = el("button", "pg-icon-btn");
  regenerateButton.type = "button";
  regenerateButton.title = "生成新的密码";
  regenerateButton.append(regenerateIcon());

  const copyButton = el("button", "pg-icon-btn");
  copyButton.type = "button";
  copyButton.title = "复制密码";
  copyButton.append(copyIcon());

  actions.append(regenerateButton, copyButton);
  card.append(passwordText, actions);

  // 配置卡片：长度
  const lengthLabel = el("div", "pg-config-label", "长度");
  const lengthInput = el("input", "pg-input");
  lengthInput.type = "number";
  lengthInput.min = String(MIN_LENGTH);
  lengthInput.max = String(MAX_LENGTH);
  const lengthCard = el("div", "pg-card pg-config");
  const lengthGroup = el("div", "pg-length-group");
  lengthGroup.append(
    lengthLabel,
    stepperControl(
      lengthInput,
      () => MIN_LENGTH,
      () => MAX_LENGTH,
      (value) => {
        if (settings.length !== value) update({ length: value });
      },
    ),
  );
  lengthCard.append(lengthGroup);

  // 配置卡片：包含
  const includeLabel = el("div", "pg-config-label", "包含");
  const includeRow = el("div", "pg-check-row");
  const minRow = el("div", "pg-min-row");
  const ambiguousRow = el("div", "pg-ambiguous-row");
  const includeCard = el("div", "pg-card pg-config");
  includeCard.append(includeLabel, includeRow, minRow, ambiguousRow);

  // 历史记录卡片
  const historyCard = el("div", "pg-card pg-history");
  const historyTitle = el("div", "pg-config-label", "最近生成");
  const historyList = el("div", "pg-history-list");
  historyCard.append(historyTitle, historyList);

  let settings: PassGenSettings = { ...defaults };
  let currentPassword = "";
  let history: string[] = [];
  let generating: Promise<void> = Promise.resolve();

  function pushHistory(password: string): void {
    if (!password) return;
    history = [password, ...history].slice(0, HISTORY_LIMIT);
    renderHistory();
  }

  function renderHistory(): void {
    historyList.replaceChildren();
    if (history.length === 0) {
      historyList.classList.add("pg-empty");
      historyList.append(el("div", "pg-history-empty", "暂无历史记录"));
      return;
    }
    historyList.classList.remove("pg-empty");
    history.forEach((password, index) => {
      const row = el("div", `pg-history-item pg-tint-${index % TINT_COUNT}`);
      row.title = "点击复制";
      const text = el("span", "pg-history-text");
      renderPassword(text, password);
      row.append(text);
      row.addEventListener("click", () => {
        void copyText(password).then(() => showToast("已复制"));
      });
      historyList.append(row);
    });
  }

  async function generate(): Promise<void> {
    error.textContent = "";
    try {
      const result = await Toolbox.runTool(id, {
        action: "generate",
        text: "",
        options: { ...settings },
      });
      pushHistory(currentPassword);
      currentPassword = result.text;
      renderPassword(passwordText, currentPassword);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
  }

  // regenerate serializes generation calls so rapid setting changes cannot
  // interleave results; only the latest settings matter.
  function regenerate(): void {
    generating = generating.then(() => generate());
  }

  regenerateButton.addEventListener("click", regenerate);
  copyButton.addEventListener("click", () => {
    if (!currentPassword) return;
    void copyText(currentPassword).then(() => showToast("已复制"));
  });

  async function saveSettings(): Promise<void> {
    try {
      await Toolbox.setSettings(id, { ...settings });
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
  }

  function update(next: Partial<PassGenSettings>): void {
    settings = { ...settings, ...next };
    void saveSettings();
    regenerate();
  }

  // 长度
  lengthInput.addEventListener("input", () => {
    const value = Number(lengthInput.value);
    if (!Number.isFinite(value) || value < MIN_LENGTH || value > MAX_LENGTH) return;
    update({ length: value });
  });
  lengthInput.addEventListener("blur", () => {
    const value = clampInt(Number(lengthInput.value), MIN_LENGTH, MAX_LENGTH);
    if (String(value) !== lengthInput.value) lengthInput.value = String(value);
    if (settings.length !== value) update({ length: value });
  });

  // 包含
  const checks: [keyof PassGenSettings, string][] = [
    ["upper", "A-Z"],
    ["lower", "a-z"],
    ["digit", "0-9"],
    ["symbol", "!@#$%^&*"],
  ];
  const checkInputs = new Map<keyof PassGenSettings, HTMLInputElement>();
  for (const [key, label] of checks) {
    const wrapper = el("label", "pg-check");
    const input = el("input");
    input.type = "checkbox";
    input.checked = settings[key] as boolean;
    input.addEventListener("change", () => update({ [key]: input.checked } as Partial<PassGenSettings>));
    checkInputs.set(key, input);
    wrapper.append(input, el("span", undefined, label));
    includeRow.append(wrapper);
  }

  // 最少个数
  function minCountField(label: string, key: "minDigits" | "minSymbols"): HTMLDivElement {
    const wrapper = el("div", "pg-min-field");
    wrapper.append(el("div", "pg-config-label", label));
    const input = el("input", "pg-input");
    input.type = "number";
    input.min = "0";
    input.max = String(MAX_LENGTH);
    input.value = String(settings[key]);
    input.addEventListener("input", () => {
      const value = Number(input.value);
      if (!Number.isFinite(value) || value < 0 || value > settings.length) return;
      update({ [key]: value } as Partial<PassGenSettings>);
    });
    input.addEventListener("blur", () => {
      const value = clampInt(Number(input.value), 0, settings.length);
      input.value = String(value);
      if (settings[key] !== value) update({ [key]: value } as Partial<PassGenSettings>);
    });
    wrapper.append(
      stepperControl(
        input,
        () => 0,
        () => settings.length,
        (value) => {
          if (settings[key] !== value) update({ [key]: value } as Partial<PassGenSettings>);
        },
      ),
    );
    return wrapper;
  }
  minRow.append(minCountField("数字最少个数", "minDigits"), minCountField("特殊字符最少个数", "minSymbols"));

  // 避免易混淆的字符
  const ambiguousCheck = el("label", "pg-check");
  const ambiguousInput = el("input");
  ambiguousInput.type = "checkbox";
  ambiguousInput.checked = settings.avoidAmbiguous;
  ambiguousInput.addEventListener("change", () => update({ avoidAmbiguous: ambiguousInput.checked }));
  ambiguousCheck.append(ambiguousInput, el("span", undefined, "避免易混淆的字符"));
  ambiguousRow.append(ambiguousCheck);

  section.append(header, intro, card, error, lengthCard, includeCard, historyCard);
  fragment.append(section);

  void Toolbox.getSettings(id)
    .then((raw) => {
      settings = readSettings(raw);
    })
    .catch(() => undefined)
    .finally(() => {
      lengthInput.value = String(settings.length);
      for (const [key, input] of checkInputs) {
        input.checked = settings[key] as boolean;
      }
      ambiguousInput.checked = settings.avoidAmbiguous;
      renderHistory();
      regenerate();
    });

  return fragment;
}
