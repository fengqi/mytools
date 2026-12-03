import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type ToolAction = { action: string; label: string; primary?: boolean };

function stringValue(raw: Record<string, unknown>, key: string, fallback: string): string {
  const value = raw[key];
  return typeof value === "string" && value !== "" ? value : fallback;
}

function boolValue(raw: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = raw[key];
  return typeof value === "boolean" ? value : fallback;
}

function segmented(
  options: [string, string][],
  value: string,
  onSelect: (value: string) => void,
): HTMLDivElement {
  const group = document.createElement("div");
  group.className = "segmented";
  const buttons: HTMLButtonElement[] = [];
  for (const [optionValue, label] of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = optionValue === value ? "active" : "";
    button.addEventListener("click", () => {
      for (const item of buttons) item.classList.toggle("active", item === button);
      onSelect(optionValue);
    });
    buttons.push(button);
    group.append(button);
  }
  return group;
}

function settingsRow(label: string, controlElement: HTMLElement, description: string): HTMLDivElement {
  const row = document.createElement("div");
  row.className = "settings-row";
  const name = document.createElement("div");
  name.className = "settings-name";
  name.textContent = label;
  const descriptionElement = document.createElement("div");
  descriptionElement.className = "settings-description";
  descriptionElement.textContent = description;
  row.append(name, controlElement, descriptionElement);
  return row;
}

function control(element: HTMLElement): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.className = "settings-control";
  wrapper.append(element);
  return wrapper;
}

type SettingsUpdate<S> = <K extends keyof S>(key: K, value: S[K]) => void;

type LayoutOptions<S extends object> = {
  id: string;
  title: string;
  intro: string;
  resultLabel: string;
  actions: ToolAction[];
  defaults: S;
  readSettings: (raw: Record<string, unknown>) => S;
  settingsTitle: string;
  settingsRows: (settings: S, update: SettingsUpdate<S>) => HTMLElement[];
};

function createToolLayout<S extends object>(options: LayoutOptions<S>): DocumentFragment {
  document.querySelector("#settings-overlay")?.replaceChildren();

  const fragment = document.createDocumentFragment();
  const section = document.createElement("section");
  section.className = "section tool-view";

  const header = document.createElement("div");
  header.className = "tool-header";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "back-button";
  back.dataset.action = "back";
  back.textContent = "← 返回";
  const title = document.createElement("h2");
  title.className = "section-title";
  title.textContent = options.title;
  header.append(back, title);

  const intro = document.createElement("div");
  intro.className = "tool-intro";
  intro.textContent = options.intro;

  const input = document.createElement("textarea");
  input.className = "tool-textarea";
  input.placeholder = options.intro;
  input.spellcheck = false;

  const buttons = document.createElement("div");
  buttons.className = "tool-buttons";
  for (const item of options.actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = item.primary ? "tool-action primary" : "tool-action";
    button.textContent = item.label;
    button.addEventListener("click", () => void run(item.action));
    buttons.append(button);
  }
  const swapButton = document.createElement("button");
  swapButton.type = "button";
  swapButton.className = "tool-action ghost";
  swapButton.textContent = "⇅ 交换";
  const settingsButton = document.createElement("button");
  settingsButton.type = "button";
  settingsButton.className = "tool-action ghost";
  settingsButton.textContent = "设置";
  buttons.append(swapButton, settingsButton);

  const resultLabel = document.createElement("div");
  resultLabel.className = "result-label";
  resultLabel.textContent = options.resultLabel;

  const output = document.createElement("textarea");
  output.className = "tool-textarea";
  output.placeholder = options.resultLabel;
  output.readOnly = true;

  const error = document.createElement("div");
  error.className = "tool-error";
  error.setAttribute("role", "alert");

  let settings: S = { ...options.defaults };
  void Toolbox.getSettings(options.id).then((raw) => {
    settings = options.readSettings(raw);
  });

  let autoTimer: number | undefined;

  async function run(next: string): Promise<void> {
    error.textContent = "";
    try {
      const result = await Toolbox.runTool(options.id, { action: next, text: input.value });
      output.value = result.text;
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
  }

  swapButton.addEventListener("click", () => {
    const previous = input.value;
    input.value = output.value;
    output.value = previous;
  });

  input.addEventListener("input", () => {
    const auto = stringValue(settings as unknown as Record<string, unknown>, "auto", "off");
    if (auto !== "encode" && auto !== "decode") return;
    if (autoTimer !== undefined) window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => void run(auto), 200);
  });

  function openSettings(): void {
    const overlay = document.querySelector<HTMLElement>("#settings-overlay");
    if (!overlay) return;
    const panel = document.createElement("div");
    panel.className = "settings-panel";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "settings-close";
    close.textContent = "×";
    const heading = document.createElement("h3");
    heading.className = "settings-title";
    heading.textContent = options.settingsTitle;
    const rows = document.createElement("div");
    rows.className = "settings-rows";

    const update: SettingsUpdate<S> = (key, value) => {
      settings = { ...settings, [key]: value } as S;
      void Toolbox.setSettings(options.id, { ...settings } as Record<string, unknown>);
    };
    rows.append(...options.settingsRows(settings, update));

    panel.append(close, heading, rows);
    overlay.replaceChildren(panel);
    close.addEventListener("click", () => overlay.replaceChildren());
    overlay.onclick = (event) => {
      if (event.target === overlay) overlay.replaceChildren();
    };
  }

  settingsButton.addEventListener("click", openSettings);

  section.append(header, intro, input, buttons, resultLabel, output, error);
  fragment.append(section);
  return fragment;
}

type UrlEncodeSettings = {
  charset: string;
  auto: string;
  spaceAsPlus: boolean;
  plusAsSpace: boolean;
};

const urlEncodeDefaults: UrlEncodeSettings = {
  charset: "utf-8",
  auto: "off",
  spaceAsPlus: true,
  plusAsSpace: true,
};

function readUrlEncodeSettings(raw: Record<string, unknown>): UrlEncodeSettings {
  return {
    charset: stringValue(raw, "charset", urlEncodeDefaults.charset),
    auto: stringValue(raw, "auto", urlEncodeDefaults.auto),
    spaceAsPlus: boolValue(raw, "spaceAsPlus", urlEncodeDefaults.spaceAsPlus),
    plusAsSpace: boolValue(raw, "plusAsSpace", urlEncodeDefaults.plusAsSpace),
  };
}

function urlEncodeSettingsRows(
  settings: UrlEncodeSettings,
  update: SettingsUpdate<UrlEncodeSettings>,
): HTMLElement[] {
  return [
    settingsRow(
      "字符集编码",
      control(
        segmented(
          [
            ["utf-8", "UTF-8"],
            ["gb2312", "GB2312"],
          ],
          settings.charset,
          (value) => update("charset", value),
        ),
      ),
      "设置字符集编码。GB2312 会先按 GBK 编码后再做百分号转义。",
    ),
    settingsRow(
      "自动编码/解码",
      control(
        segmented(
          [
            ["off", "关闭"],
            ["encode", "自动编码"],
            ["decode", "自动解码"],
          ],
          settings.auto,
          (value) => update("auto", value),
        ),
      ),
      "设置当原文本框内容改变后是否自动进行编码或者解码",
    ),
    settingsRow(
      "编码空格处理",
      control(
        segmented(
          [
            ["plus", "空格 → +"],
            ["percent", "空格 → %20"],
          ],
          settings.spaceAsPlus ? "plus" : "percent",
          (value) => update("spaceAsPlus", value === "plus"),
        ),
      ),
      "设置编码时空格输出为 + 还是 %20。",
    ),
    settingsRow(
      "解码加号处理",
      control(
        segmented(
          [
            ["space", "+ → 空格"],
            ["keep", "保留 +"],
          ],
          settings.plusAsSpace ? "space" : "keep",
          (value) => update("plusAsSpace", value === "space"),
        ),
      ),
      "设置解码时是否把 + 当作空格处理。",
    ),
  ];
}

export function renderUrlEncodeTool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  return createToolLayout({
    id,
    title: tool?.title ?? "UrlEncode编码/解码",
    intro: "请输入要进行 URL 编码或解码的字符",
    resultLabel: "URL 编码或解码的结果：",
    actions: [
      { action: "encode", label: "编码 (Encode)", primary: true },
      { action: "decode", label: "解码 (Decode)" },
    ],
    defaults: urlEncodeDefaults,
    readSettings: readUrlEncodeSettings,
    settingsTitle: "UrlEncode 设置",
    settingsRows: urlEncodeSettingsRows,
  });
}
