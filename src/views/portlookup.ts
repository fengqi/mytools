import "./portlookup.css";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type PortEntry = {
  protocol: string;
  address: string;
  port: number;
  process?: string;
  pid?: number;
};

type ListOutput = {
  entries: PortEntry[];
};

/** 自动刷新档位：秒数 + 下拉显示文案，off 表示关闭。 */
const autoOptions: [string, string][] = [
  ["off", "关闭"],
  ["1", "1s"],
  ["5", "5s"],
  ["10", "10s"],
  ["30", "30s"],
  ["60", "1m"],
  ["300", "5m"],
];

// 离开工具页时清掉自动刷新定时器，避免旧视图闭包继续触发。
let activeTimer: number | undefined;

export function cleanupPortLookupTool(): void {
  if (activeTimer !== undefined) {
    window.clearInterval(activeTimer);
    activeTimer = undefined;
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

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

export function renderPortLookupTool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view");

  const header = el("div", "tool-header");
  const back = el("button", "back-button", "← 返回");
  back.type = "button";
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "端口占用"));

  const intro = el(
    "div",
    "tool-intro",
    "列出当前系统监听的 TCP 与已绑定的 UDP 端口；进程信息来自 lsof",
  );

  const toolbar = el("div", "pl-toolbar");
  const searchWrap = el("div", "pl-search");
  const searchInput = el("input", "pl-search-input") as HTMLInputElement;
  searchInput.type = "text";
  searchInput.placeholder = "搜索端口 / 地址 / 进程";
  searchInput.spellcheck = false;
  const clearButton = el("button", "pl-search-clear", "×");
  clearButton.type = "button";
  searchWrap.append(searchInput, clearButton);

  const actions = el("div", "pl-actions");
  const refreshButton = el("button", "tool-action primary", "刷新");
  refreshButton.type = "button";
  const autoSelect = el("select", "pl-select") as HTMLSelectElement;
  for (const [value, label] of autoOptions) {
    const option = el("option", undefined, label) as HTMLOptionElement;
    option.value = value;
    autoSelect.append(option);
  }
  autoSelect.value = "off";
  actions.append(refreshButton, autoSelect);
  toolbar.append(searchWrap, actions);

  const error = el("div", "tool-error");
  error.setAttribute("role", "alert");

  const table = el("table", "pl-table");
  const thead = el("thead");
  const headRow = el("tr");
  // 可排序列：端口 / 进程 / PID；协议与本地地址保持默认顺序。
  type SortKey = "port" | "process" | "pid";
  let sortKey: SortKey | undefined;
  let sortAsc = true;
  const columns: [string, SortKey | undefined][] = [
    ["协议", undefined],
    ["本地地址", undefined],
    ["端口", "port"],
    ["进程", "process"],
    ["PID", "pid"],
  ];
  const sortMarks = new Map<SortKey, HTMLElement>();
  for (const [label, key] of columns) {
    const th = el("th", undefined, label);
    if (key) {
      th.classList.add("pl-sortable");
      // 符号容器固定宽度，无排序时留空占位，列宽不随符号出现跳变。
      const mark = el("span", "pl-sort-mark", "");
      th.append(mark);
      sortMarks.set(key, mark);
      th.addEventListener("click", () => {
        if (sortKey === key) {
          sortAsc = !sortAsc;
        } else {
          sortKey = key;
          sortAsc = true;
        }
        updateSortMarks();
        applyFilter();
      });
    }
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = el("tbody");
  table.append(thead, tbody);

  function updateSortMarks(): void {
    for (const [key, mark] of sortMarks) {
      const th = mark.parentElement!;
      const active = sortKey === key;
      th.classList.toggle("pl-sorted", active);
      mark.textContent = active ? (sortAsc ? "↑" : "↓") : "";
    }
  }

  // 序号守卫：慢请求返回晚于新请求时直接丢弃，避免旧数据覆盖新数据。
  let sequence = 0;
  // 最近一次拉取的全量数据，搜索过滤始终基于它。
  let latestEntries: PortEntry[] = [];

  function renderEntries(entries: PortEntry[], emptyText: string): void {
    tbody.replaceChildren();
    if (entries.length === 0) {
      const row = el("tr", "pl-empty-row");
      const cell = el("td", undefined, emptyText);
      cell.colSpan = 5;
      row.append(cell);
      tbody.append(row);
      return;
    }
    for (const item of entries) {
      const row = el("tr");
      const proto = el("td");
      proto.append(el("span", `pl-proto ${item.protocol === "TCP" ? "pl-proto-tcp" : "pl-proto-udp"}`, item.protocol));
      row.append(proto, el("td", "pl-mono", item.address), el("td", "pl-mono", String(item.port)));
      row.append(el("td", undefined, item.process ?? ""));
      row.append(el("td", "pl-mono", item.pid ? String(item.pid) : ""));
      tbody.append(row);
    }
  }

  function matchesQuery(item: PortEntry, query: string): boolean {
    const haystack =
      `${item.protocol} ${item.address} ${item.port} ${item.process ?? ""} ${item.pid ?? ""}`.toLowerCase();
    return haystack.includes(query);
  }

  function sortEntries(entries: PortEntry[]): PortEntry[] {
    if (!sortKey) return entries;
    const sorted = [...entries];
    sorted.sort((a, b) => {
      let result = 0;
      if (sortKey === "port") {
        result = a.port - b.port;
      } else if (sortKey === "pid") {
        result = (a.pid ?? 0) - (b.pid ?? 0);
      } else {
        result = (a.process ?? "").localeCompare(b.process ?? "");
      }
      return sortAsc ? result : -result;
    });
    return sorted;
  }

  function applyFilter(): void {
    const query = searchInput.value.trim().toLowerCase();
    searchWrap.classList.toggle("has-value", searchInput.value !== "");
    if (query === "") {
      renderEntries(sortEntries(latestEntries), "暂无监听端口");
      return;
    }
    renderEntries(
      sortEntries(latestEntries.filter((item) => matchesQuery(item, query))),
      "无匹配端口",
    );
  }

  async function refresh(): Promise<void> {
    const current = ++sequence;
    refreshButton.disabled = true;
    error.textContent = "";
    try {
      const result = await Toolbox.runTool(id, { action: "list", text: "" });
      if (current !== sequence) return;
      latestEntries = (JSON.parse(result.text) as ListOutput).entries;
      applyFilter();
    } catch (cause) {
      if (current === sequence) error.textContent = errorMessage(cause);
    } finally {
      if (current === sequence) refreshButton.disabled = false;
    }
  }

  refreshButton.addEventListener("click", () => void refresh());

  searchInput.addEventListener("input", applyFilter);
  clearButton.addEventListener("click", () => {
    searchInput.value = "";
    applyFilter();
  });

  autoSelect.addEventListener("change", () => {
    if (activeTimer !== undefined) {
      window.clearInterval(activeTimer);
      activeTimer = undefined;
    }
    if (autoSelect.value === "off") return;
    activeTimer = window.setInterval(() => void refresh(), Number(autoSelect.value) * 1000);
  });

  section.append(header, intro, toolbar, table, error);
  fragment.append(section);

  void refresh();
  return fragment;
}
