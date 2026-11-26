import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { foldGutter, HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type JsonSettings = {
  indent: string;
  indentSize: number;
};

const defaultSettings: JsonSettings = {
  indent: "space",
  indentSize: 4,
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

function segmented(
  options: [string, string][],
  value: string,
  onSelect: (value: string) => void,
): HTMLDivElement {
  const group = el("div", "segmented");
  const buttons: HTMLButtonElement[] = [];
  for (const [optionValue, label] of options) {
    const button = actionButton(label, optionValue === value ? "active" : "", () => {
      for (const item of buttons) item.classList.toggle("active", item === button);
      onSelect(optionValue);
    });
    buttons.push(button);
    group.append(button);
  }
  return group;
}

function control(element: HTMLElement): HTMLDivElement {
  const wrapper = el("div", "settings-control");
  wrapper.append(element);
  return wrapper;
}

function settingsRow(label: string, input: HTMLElement, description: string): HTMLDivElement {
  const row = el("div", "settings-row");
  row.append(el("div", "settings-name", label), input, el("div", "settings-description", description));
  return row;
}

function readSettings(raw: Record<string, unknown>): JsonSettings {
  const indent = typeof raw.indent === "string" && raw.indent !== "" ? raw.indent : defaultSettings.indent;
  const rawSize = raw.indentSize;
  const parsed = typeof rawSize === "number" ? rawSize : Number(rawSize);
  const indentSize = parsed === 2 || parsed === 4 || parsed === 8 ? parsed : defaultSettings.indentSize;
  return { indent, indentSize };
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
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

const jsonHighlightStyle = HighlightStyle.define([
  { tag: t.propertyName, color: "var(--accent)" },
  { tag: t.string, color: "var(--success)" },
  { tag: t.number, color: "var(--json-number)" },
  { tag: t.bool, color: "var(--json-literal)" },
  { tag: t.null, color: "var(--json-literal)" },
]);

const jsonEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13px",
    border: "1px solid var(--border)",
    borderRadius: "12px",
    overflow: "hidden",
    backgroundColor: "var(--card)",
    color: "var(--fg)",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    lineHeight: "1.6",
  },
  ".cm-content": {
    padding: "10px 0",
  },
  ".cm-gutters": {
    backgroundColor: "var(--card)",
    color: "var(--muted)",
    border: "none",
    borderRight: "1px solid var(--border)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: "0 8px 0 12px",
  },
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 4px 0 0",
  },
  ".cm-foldGutter": {
    color: "var(--muted)",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--fg)",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
  },
  ".cm-placeholder": {
    color: "var(--muted)",
  },
});

let activeEditor: EditorView | null = null;

export function cleanupJsonTool(): void {
  activeEditor?.destroy();
  activeEditor = null;
}

export function renderJsonFormatTool(state: AppState, id: string): DocumentFragment {
  cleanupJsonTool();
  document.querySelector("#settings-overlay")?.replaceChildren();

  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section json-view");

  const header = el("div", "tool-header");
  const back = actionButton("← 返回", "back-button");
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "JSON 格式化"));

  const editorHost = el("div", "json-editor");
  const editor = new EditorView({
    state: EditorState.create({
      doc: "",
      extensions: [
        lineNumbers(),
        foldGutter({
          markerDOM: (open) => el("span", "json-fold-marker", open ? "▼" : "▶"),
        }),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        json(),
        syntaxHighlighting(jsonHighlightStyle),
        EditorView.lineWrapping,
        placeholder("请输入 JSON 或需要处理的文本"),
        jsonEditorTheme,
      ],
    }),
    parent: editorHost,
  });
  activeEditor = editor;

  function replaceDoc(text: string): void {
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } });
  }

  const status = el("div", "json-status");
  status.setAttribute("role", "status");

  let settings: JsonSettings = { ...defaultSettings };
  void Toolbox.getSettings(id).then((raw) => {
    settings = readSettings(raw);
  });
  let statusTimer: number | undefined;

  function setStatus(message: string, isError = false): void {
    status.textContent = message;
    status.classList.toggle("error", isError);
    if (statusTimer !== undefined) {
      window.clearTimeout(statusTimer);
      statusTimer = undefined;
    }
    if (!isError) {
      statusTimer = window.setTimeout(() => {
        status.textContent = "";
        status.classList.remove("error");
      }, 2000);
    }
  }

  async function run(action: string, label: string): Promise<void> {
    try {
      const result = await Toolbox.runTool(id, {
        action,
        text: editor.state.doc.toString(),
        options: { indent: settings.indent, indentSize: settings.indentSize },
      });
      replaceDoc(result.text);
      setStatus(`已完成：${label}`);
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : String(cause), true);
    }
  }

  const buttons = el("div", "json-buttons");
  buttons.append(
    actionButton("格式化校验", "ts-button blue", () => void run("format", "格式化校验")),
    actionButton("压缩", "ts-button", () => void run("minify", "压缩")),
    actionButton("转义", "ts-button", () => void run("escape", "转义")),
    actionButton("去除转义", "ts-button", () => void run("unescape", "去除转义")),
    actionButton("Unicode转中文", "ts-button", () => void run("unicodeToChinese", "Unicode转中文")),
    actionButton("中文转Unicode", "ts-button", () => void run("chineseToUnicode", "中文转Unicode")),
    actionButton("复制结果", "ts-button", () => void copyText(editor.state.doc.toString())),
    actionButton("设置", "ts-button", openSettings),
  );

  function openSettings(): void {
    const overlay = document.querySelector<HTMLElement>("#settings-overlay");
    if (!overlay) return;
    const panel = el("div", "settings-panel");
    const close = actionButton("×", "settings-close", () => overlay.replaceChildren());
    const heading = el("h3", "settings-title", "JSON 设置");
    const rows = el("div", "settings-rows");

    function update<K extends keyof JsonSettings>(key: K, value: JsonSettings[K]): void {
      settings = { ...settings, [key]: value };
      void Toolbox.setSettings(id, { ...settings });
    }

    rows.append(
      settingsRow(
        "缩进方式",
        control(
          segmented(
            [
              ["space", "空格"],
              ["tab", "Tab"],
            ],
            settings.indent,
            (value) => update("indent", value),
          ),
        ),
        "选择格式化时使用的缩进字符。",
      ),
      settingsRow(
        "缩进长度",
        control(
          segmented(
            [
              ["2", "2"],
              ["4", "4"],
              ["8", "8"],
            ],
            String(settings.indentSize),
            (value) => update("indentSize", Number(value)),
          ),
        ),
        "空格缩进的长度；Tab 模式下忽略此设置。",
      ),
    );

    panel.append(close, heading, rows);
    overlay.replaceChildren(panel);
    overlay.onclick = (event) => {
      if (event.target === overlay) overlay.replaceChildren();
    };
  }

  section.append(header, editorHost, status, buttons);
  fragment.append(section);
  return fragment;
}
