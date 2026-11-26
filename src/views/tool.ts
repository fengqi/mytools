import { Toolbox } from "../mygo";
import type { AppState } from "../store";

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

const defaultSettings: Base64Settings = {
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

function stringValue(raw: Record<string, unknown>, key: string, fallback: string): string {
  const value = raw[key];
  return typeof value === "string" ? value : fallback;
}

function boolValue(raw: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = raw[key];
  return typeof value === "boolean" ? value : fallback;
}

function readSettings(raw: Record<string, unknown>): Base64Settings {
  return {
    charset: stringValue(raw, "charset", defaultSettings.charset),
    auto: stringValue(raw, "auto", defaultSettings.auto),
    decodeFormat: stringValue(raw, "decodeFormat", defaultSettings.decodeFormat),
    decodeSpace: boolValue(raw, "decodeSpace", defaultSettings.decodeSpace),
    encodeInputFormat: stringValue(raw, "encodeInputFormat", defaultSettings.encodeInputFormat),
    encodeOutputFormat: stringValue(raw, "encodeOutputFormat", defaultSettings.encodeOutputFormat),
    replacePlus: boolValue(raw, "replacePlus", defaultSettings.replacePlus),
    replaceSlash: boolValue(raw, "replaceSlash", defaultSettings.replaceSlash),
    replaceEqual: boolValue(raw, "replaceEqual", defaultSettings.replaceEqual),
    replaceEqualWith: stringValue(raw, "replaceEqualWith", defaultSettings.replaceEqualWith),
    replaceOnDecode: boolValue(raw, "replaceOnDecode", defaultSettings.replaceOnDecode),
  };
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

export function renderToolView(state: AppState, id: string): DocumentFragment {
  document.querySelector("#settings-overlay")?.replaceChildren();
  const tool = state.tools.find((item) => item.id === id);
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
  title.textContent = tool?.title ?? "工具";
  header.append(back, title);

  const intro = document.createElement("div");
  intro.className = "tool-intro";
  intro.textContent = "请输入要进行 Base64 编码或解码的字符";

  const input = document.createElement("textarea");
  input.className = "tool-textarea";
  input.placeholder = "请输入要进行 Base64 编码或解码的字符";
  input.spellcheck = false;

  const buttons = document.createElement("div");
  buttons.className = "tool-buttons";
  const encodeButton = document.createElement("button");
  encodeButton.type = "button";
  encodeButton.className = "tool-action active";
  encodeButton.textContent = "编码 (Encode)";
  const decodeButton = document.createElement("button");
  decodeButton.type = "button";
  decodeButton.className = "tool-action";
  decodeButton.textContent = "解码 (Decode)";
  const swapButton = document.createElement("button");
  swapButton.type = "button";
  swapButton.className = "tool-action ghost";
  swapButton.textContent = "⇅ 交换";
  const settingsButton = document.createElement("button");
  settingsButton.type = "button";
  settingsButton.className = "tool-action ghost";
  settingsButton.textContent = "设置";
  buttons.append(encodeButton, decodeButton, swapButton, settingsButton);

  const resultLabel = document.createElement("div");
  resultLabel.className = "result-label";
  resultLabel.textContent = "Base64 编码或解码的结果：";

  const output = document.createElement("textarea");
  output.className = "tool-textarea";
  output.placeholder = "Base64 编码或解码的结果";
  output.readOnly = true;

  const error = document.createElement("div");
  error.className = "tool-error";
  error.setAttribute("role", "alert");

  let settings: Base64Settings = { ...defaultSettings };
  void Toolbox.getSettings(id).then((raw) => {
    settings = readSettings(raw);
  });

  let autoTimer: number | undefined;

  function setAction(next: "encode" | "decode"): void {
    encodeButton.classList.toggle("active", next === "encode");
    decodeButton.classList.toggle("active", next === "decode");
  }

  async function run(next: "encode" | "decode"): Promise<void> {
    setAction(next);
    error.textContent = "";
    try {
      const result = await Toolbox.runTool(id, { action: next, text: input.value });
      output.value = result.text;
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
  }

  encodeButton.addEventListener("click", () => void run("encode"));
  decodeButton.addEventListener("click", () => void run("decode"));
  swapButton.addEventListener("click", () => {
    const previous = input.value;
    input.value = output.value;
    output.value = previous;
  });

  input.addEventListener("input", () => {
    if (settings.auto !== "encode" && settings.auto !== "decode") return;
    if (autoTimer !== undefined) window.clearTimeout(autoTimer);
    const autoAction = settings.auto;
    autoTimer = window.setTimeout(() => void run(autoAction), 200);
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
    heading.textContent = "Base64 设置";
    const rows = document.createElement("div");
    rows.className = "settings-rows";

    function update<K extends keyof Base64Settings>(key: K, value: Base64Settings[K]): void {
      settings = { ...settings, [key]: value };
      void Toolbox.setSettings(id, { ...settings });
    }

    function control(element: HTMLElement): HTMLDivElement {
      const wrapper = document.createElement("div");
      wrapper.className = "settings-control";
      wrapper.append(element);
      return wrapper;
    }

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

    rows.append(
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
    );

    panel.append(close, heading, rows);
    overlay.replaceChildren(panel);
    close.addEventListener("click", () => overlay.replaceChildren());
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) overlay.replaceChildren();
    });
  }

  settingsButton.addEventListener("click", openSettings);

  section.append(header, intro, input, buttons, resultLabel, output, error);
  fragment.append(section);
  return fragment;
}
