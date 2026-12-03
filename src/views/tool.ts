import { Toolbox } from "../mygo";
import type { AppState } from "../store";
import { renderJsonFormatTool } from "./jsonformat";
import { renderHolidayCalendarTool } from "./holidaycalendar";
import { renderIpLookupTool } from "./iplookup";
import { cleanupTimestampTool, renderTimestampTool } from "./timestamp";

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

function checkBox(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.className = "settings-check";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  wrapper.append(input, document.createTextNode(label));
  return wrapper;
}

function settingsRow(label: string, control: HTMLElement, description: string): HTMLDivElement {
  const row = document.createElement("div");
  row.className = "settings-row";
  const name = document.createElement("div");
  name.className = "settings-name";
  name.textContent = label;
  const descriptionElement = document.createElement("div");
  descriptionElement.className = "settings-description";
  descriptionElement.textContent = description;
  row.append(name, control, descriptionElement);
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

type Base64Settings = {
  charset: string;
  auto: string;
  decodeFormat: string;
  decodeSpace: boolean;
  encodeInputFormat: string;
  encodeOutputFormat: string;
  replacePlus: boolean;
  replaceSlash: boolean;
  replaceEqual: boolean;
  replaceEqualWith: string;
  replaceOnDecode: boolean;
};

const base64Defaults: Base64Settings = {
  charset: "utf-8",
  auto: "off",
  decodeFormat: "text",
  decodeSpace: false,
  encodeInputFormat: "text",
  encodeOutputFormat: "plain",
  replacePlus: false,
  replaceSlash: false,
  replaceEqual: false,
  replaceEqualWith: "",
  replaceOnDecode: true,
};

function readBase64Settings(raw: Record<string, unknown>): Base64Settings {
  return {
    charset: stringValue(raw, "charset", base64Defaults.charset),
    auto: stringValue(raw, "auto", base64Defaults.auto),
    decodeFormat: stringValue(raw, "decodeFormat", base64Defaults.decodeFormat),
    decodeSpace: boolValue(raw, "decodeSpace", base64Defaults.decodeSpace),
    encodeInputFormat: stringValue(raw, "encodeInputFormat", base64Defaults.encodeInputFormat),
    encodeOutputFormat: stringValue(raw, "encodeOutputFormat", base64Defaults.encodeOutputFormat),
    replacePlus: boolValue(raw, "replacePlus", base64Defaults.replacePlus),
    replaceSlash: boolValue(raw, "replaceSlash", base64Defaults.replaceSlash),
    replaceEqual: boolValue(raw, "replaceEqual", base64Defaults.replaceEqual),
    replaceEqualWith: stringValue(raw, "replaceEqualWith", base64Defaults.replaceEqualWith),
    replaceOnDecode: boolValue(raw, "replaceOnDecode", base64Defaults.replaceOnDecode),
  };
}

function base64SettingsRows(
  settings: Base64Settings,
  update: SettingsUpdate<Base64Settings>,
): HTMLElement[] {
  const decodeControl = document.createElement("div");
  decodeControl.className = "settings-control";
  decodeControl.append(
    segmented(
      [
        ["text", "文本"],
        ["hex", "H"],
        ["unicode", "\\u"],
        ["numeric", "&#"],
        ["object", "{...}"],
      ],
      settings.decodeFormat,
      (value) => update("decodeFormat", value),
    ),
    checkBox("非纯文本输出时，加上空格", settings.decodeSpace, (checked) =>
      update("decodeSpace", checked),
    ),
  );

  const replaceControl = document.createElement("div");
  replaceControl.className = "settings-control";
  const equalRow = document.createElement("div");
  equalRow.className = "settings-inline";
  const equalInput = document.createElement("input");
  equalInput.type = "text";
  equalInput.className = "small-input";
  equalInput.value = settings.replaceEqualWith;
  equalInput.addEventListener("input", () => update("replaceEqualWith", equalInput.value));
  equalRow.append(
    checkBox("将 = 替换为", settings.replaceEqual, (checked) => update("replaceEqual", checked)),
    equalInput,
  );
  replaceControl.append(
    checkBox("将 + 替换为 -", settings.replacePlus, (checked) => update("replacePlus", checked)),
    checkBox("将 / 替换为 _", settings.replaceSlash, (checked) => update("replaceSlash", checked)),
    equalRow,
    checkBox("解码时也替换", settings.replaceOnDecode, (checked) =>
      update("replaceOnDecode", checked),
    ),
  );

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
      "设置字符集编码。GB2312 无法使用 16 进制输出功能",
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
      "解码输出格式",
      decodeControl,
      "设置 Base64 解码后输出的形式。如果字符集编码为 GB2312，则此设置无效。加空格：\\u5728\\u4F7F\\u7528 → \\u5728 \\u4F7F \\u7528",
    ),
    settingsRow(
      "编码输入格式",
      control(
        segmented(
          [
            ["text", "文本"],
            ["hex", "H"],
            ["object", "{...}"],
          ],
          settings.encodeInputFormat,
          (value) => update("encodeInputFormat", value),
        ),
      ),
      "设置 Base64 编码输入的形式。如果字符集编码为 GB2312，则此设置无效。",
    ),
    settingsRow(
      "编码输出格式",
      control(
        segmented(
          [
            ["plain", "纯文本"],
            ["url", "URL 编码"],
          ],
          settings.encodeOutputFormat,
          (value) => update("encodeOutputFormat", value),
        ),
      ),
      "设置 Base64 编码后输出的格式，其中 URL 编码使用 encodeURIComponent 函数完成",
    ),
    settingsRow(
      "编码符号替换",
      replaceControl,
      "将编码结果中的特殊符号（+ / =）替换为别的内容。解码时也替换：在解码之前，先对待解码的文本逆向进行上述勾选的替换规则一遍。",
    ),
  ];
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

function renderBase64Tool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  return createToolLayout({
    id,
    title: tool?.title ?? "Base64 编解码",
    intro: "请输入要进行 Base64 编码或解码的字符",
    resultLabel: "Base64 编码或解码的结果：",
    actions: [
      { action: "encode", label: "编码 (Encode)", primary: true },
      { action: "decode", label: "解码 (Decode)" },
    ],
    defaults: base64Defaults,
    readSettings: readBase64Settings,
    settingsTitle: "Base64 设置",
    settingsRows: base64SettingsRows,
  });
}

function renderUrlEncodeTool(state: AppState, id: string): DocumentFragment {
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

type TextSortSettings = {
  ignoreCase: boolean;
  noKeyLine: string;
};

const textSortDefaults: TextSortSettings = {
  ignoreCase: true,
  noKeyLine: "end",
};

function readTextSortSettings(raw: Record<string, unknown>): TextSortSettings {
  return {
    ignoreCase: boolValue(raw, "ignoreCase", textSortDefaults.ignoreCase),
    noKeyLine: stringValue(raw, "noKeyLine", textSortDefaults.noKeyLine),
  };
}

function textSortSettingsRows(
  settings: TextSortSettings,
  update: SettingsUpdate<TextSortSettings>,
): HTMLElement[] {
  return [
    settingsRow(
      "忽略大小写",
      control(
        segmented(
          [
            ["on", "忽略"],
            ["off", "区分"],
          ],
          settings.ignoreCase ? "on" : "off",
          (value) => update("ignoreCase", value === "on"),
        ),
      ),
      "设置排序时是否忽略大小写。忽略时 apple 排在 Banana 之前，区分时大写字母排在小写字母之前。",
    ),
    settingsRow(
      "无字母数字行位置",
      control(
        segmented(
          [
            ["end", "排在末尾"],
            ["front", "排在开头"],
          ],
          settings.noKeyLine,
          (value) => update("noKeyLine", value),
        ),
      ),
      "设置正序排序时，没有字母或数字的行（如空行、纯符号行）放在结果的开头还是末尾。",
    ),
  ];
}

function renderTextSortTool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  return createToolLayout({
    id,
    title: tool?.title ?? "文本排序",
    intro: "每行一条，按每行首个字母或数字字符排序",
    resultLabel: "排序结果：",
    actions: [
      { action: "asc", label: "正向排序 (Asc)", primary: true },
      { action: "desc", label: "逆向排序 (Desc)" },
    ],
    defaults: textSortDefaults,
    readSettings: readTextSortSettings,
    settingsTitle: "文本排序设置",
    settingsRows: textSortSettingsRows,
  });
}

export function renderToolView(state: AppState, id: string): DocumentFragment {
  cleanupTimestampTool();
  if (id === "json-format") return renderJsonFormatTool(state, id);
  if (id === "timestamp") return renderTimestampTool(state, id);
  if (id === "ip-lookup") return renderIpLookupTool(state, id);
  if (id === "holiday-calendar") return renderHolidayCalendarTool(state, id);
  if (id === "url-encode") return renderUrlEncodeTool(state, id);
  if (id === "text-sort") return renderTextSortTool(state, id);
  return renderBase64Tool(state, id);
}
