import "./jsonformat.css";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { foldGutter, HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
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
  ".cm-panels": {
    backgroundColor: "var(--card)",
    color: "var(--fg)",
    borderBottom: "1px solid var(--border)",
  },
  ".cm-panel.cm-search label": {
    fontSize: "12px",
    color: "var(--muted)",
  },
  ".cm-panel.cm-search input, .cm-panel.cm-search button": {
    background: "var(--card)",
    color: "var(--fg)",
    border: "1px solid var(--border)",
    borderRadius: "6px",
    padding: "2px 6px",
  },
  ".cm-panel.cm-search button:hover": {
    borderColor: "var(--accent)",
  },
  ".cm-searchMatch": {
    backgroundColor: "color-mix(in srgb, #f59e0b 35%, transparent)",
    outline: "none",
  },
  ".cm-searchMatch-selected": {
    backgroundColor: "color-mix(in srgb, var(--accent) 45%, transparent)",
  },
});

// WebKit（WKWebView）在整文档替换或滚动导致行节点重建后会残留"幽灵选区"：
// DOM 选区锚点与 CodeMirror 状态选区不一致（锚在 Element 节点或错误位置），
// 下一次 mousedown 会被 WebKit 当作"从旧锚点延伸选区"，CM 再把被污染的
// DOM 选区同步进状态，表现为一点击就选中一段文本。
// 规则：DOM 选区必须与 CM 状态选区吻合，不吻合即幽灵，直接清掉。
function clearGhostSelection(view: EditorView): void {
  try {
    const dom = document.getSelection();
    if (!dom || dom.rangeCount === 0) return;
    // 只处理锚点落在编辑器内的选区，页面其他区域的选区不归我们管
    if (!view.dom.contains(dom.anchorNode)) return;
    const main = view.state.selection.main;
    if (dom.isCollapsed) {
      if (!main.empty) {
        dom.removeAllRanges();
        return;
      }
      const head = view.domAtPos(main.head, main.assoc || undefined);
      if (dom.anchorNode !== head.node || dom.anchorOffset !== head.offset) {
        dom.removeAllRanges();
      }
      return;
    }
    // 非空 DOM 选区：健康的前提是状态选区也非空，且锚点在 from 或 to（方向都可能）
    if (!main.empty) {
      const from = view.domAtPos(main.from, main.assoc || undefined);
      const to = view.domAtPos(main.to, main.assoc || undefined);
      const anchorOk =
        (dom.anchorNode === from.node && dom.anchorOffset === from.offset) ||
        (dom.anchorNode === to.node && dom.anchorOffset === to.offset);
      if (anchorOk && dom.focusNode) return;
    }
    dom.removeAllRanges();
  } catch {
    // 选区读取/比较失败时忽略
  }
}

// 幽灵选区会话：记录"未聚焦→聚焦"的那次 mousedown，WebKit 内部被污染的
// 拖选会话会让这次点击从旧锚点延伸出一段选区（phantom）。mousedown 里对
// 未聚焦的点击直接接管（preventDefault + 自行放置光标 + 恢复滚动），幻影
// 根本不会产生；下面的 selectionchange/mouseup 收敛逻辑是接管路径抛异常
// 回落到原生流程时的兜底。
type GhostClickSession = {
  pos: number;
  hadFocus: boolean;
  shift: boolean;
  multi: boolean;
  gutter: boolean;
  dragged: boolean;
  x: number;
  y: number;
  scroll: Array<{ el: HTMLElement; top: number; left: number }>;
};
let ghostClickSession: GhostClickSession | null = null;

// session 仍活跃且满足"无修饰键、未拖动、来自未聚焦点击"时，CM 状态里
// 的非空选区只可能是 phantom
function phantomActive(view: EditorView, session: GhostClickSession): boolean {
  return (
    !session.hadFocus &&
    !session.dragged &&
    !session.shift &&
    !session.multi &&
    !session.gutter &&
    !view.state.selection.main.empty
  );
}

// WebKit 原生放置幻影选区时会把视口滚到旧锚点（= 之前的聚焦位置）。收敛
// 幻影后把滚动位置恢复回用户拖到的位置；WKWebView 的滚动是异步的，同步
// 恢复之外再补 rAF 和短延时两次。
function restoreScroll(session: GhostClickSession): void {
  for (const { el, top, left } of session.scroll) {
    if (el.scrollTop !== top) el.scrollTop = top;
    if (el.scrollLeft !== left) el.scrollLeft = left;
  }
}

function collapsePhantom(view: EditorView, session: GhostClickSession): void {
  view.dispatch({ selection: { anchor: session.pos }, scrollIntoView: false });
  restoreScroll(session);
  requestAnimationFrame(() => restoreScroll(session));
  window.setTimeout(() => {
    if (ghostClickSession === session) restoreScroll(session);
  }, 120);
}

function captureScrollStack(view: EditorView): Array<{ el: HTMLElement; top: number; left: number }> {
  const stack: Array<{ el: HTMLElement; top: number; left: number }> = [];
  for (let el: HTMLElement | null = view.scrollDOM; el; el = el.parentElement) {
    if (el.scrollTop !== 0 || el.scrollLeft !== 0) stack.push({ el, top: el.scrollTop, left: el.scrollLeft });
  }
  return stack;
}

const webkitGhostSelectionGuard = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0) {
      ghostClickSession = null;
      return false;
    }
    const target = event.target instanceof Element ? event.target : null;
    const session: GhostClickSession = {
      pos: view.state.selection.main.head,
      hadFocus: view.hasFocus,
      shift: event.shiftKey,
      multi: event.metaKey || event.ctrlKey || event.altKey,
      gutter: !!target?.closest?.(".cm-gutters"),
      dragged: false,
      x: event.clientX,
      y: event.clientY,
      scroll: captureScrollStack(view),
    };
    ghostClickSession = session;
    if (session.hadFocus) return false; // 已聚焦的点击走正常路径
    // 未聚焦→聚焦的点击是唯一触发幻影选区的场景：WebKit 内部被污染的拖选
    // 会话会让原生 mousedown 从旧锚点延伸出选区并滚到旧位置。这里接管点击：
    // preventDefault 掉原生处理，按坐标放置光标，并把 DOM/内部选区先收敛
    // 到点击位置，让 focus 触发的滚动目标落在当前视口内，避免闪烁和回跳。
    event.preventDefault();
    try {
      const pos =
        view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head;
      session.pos = pos;
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: false });
      const at = view.domAtPos(pos);
      document.getSelection()?.collapse(at.node, at.offset);
      view.focus();
      restoreScroll(session);
      requestAnimationFrame(() => restoreScroll(session));
      window.setTimeout(() => {
        if (ghostClickSession === session) restoreScroll(session);
      }, 120);
      return true; // 阻止 CodeMirror 内部 mousedown 处理，避免再开原生拖选会话
    } catch {
      return false;
    }
  },
});

document.addEventListener("mousemove", (event) => {
  const session = ghostClickSession;
  if (session && (Math.abs(event.clientX - session.x) > 4 || Math.abs(event.clientY - session.y) > 4)) {
    session.dragged = true;
  }
});

document.addEventListener("mouseup", () => {
  const session = ghostClickSession;
  const view = activeEditor;
  if (session && view && phantomActive(view, session)) {
    collapsePhantom(view, session);
  }
  ghostClickSession = null;
});

// 编辑器未聚焦时 CM 不会自己纠正 DOM 选区，幽灵会在滚动中静默生长；
// 在 selectionchange 时清掉，不给下一次点击留下污染锚点
document.addEventListener("selectionchange", () => {
  const view = activeEditor;
  if (!view) return;
  const session = ghostClickSession;
  if (session && phantomActive(view, session)) {
    collapsePhantom(view, session);
    return;
  }
  if (!view.hasFocus) clearGhostSelection(view);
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
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        highlightSelectionMatches(),
        json(),
        syntaxHighlighting(jsonHighlightStyle),
        EditorView.lineWrapping,
        placeholder("请输入 JSON 或需要处理的文本"),
        webkitGhostSelectionGuard,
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
