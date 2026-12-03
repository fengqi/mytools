import "./iplookup.css";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type IpLookupSettings = {
  language: string;
  dnsServer: string;
};

const ipLookupDefaults: IpLookupSettings = {
  language: "cn",
  dnsServer: "",
};

type DbInfo = {
  sha256: string;
  updatedAt: string;
};

type SettingsUpdate<S> = <K extends keyof S>(key: K, value: S[K]) => void;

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

function stringValue(raw: Record<string, unknown>, key: string, fallback: string): string {
  const value = raw[key];
  return typeof value === "string" && value !== "" ? value : fallback;
}

function readIpLookupSettings(raw: Record<string, unknown>): IpLookupSettings {
  return {
    language: stringValue(raw, "language", ipLookupDefaults.language),
    dnsServer: typeof raw.dnsServer === "string" ? raw.dnsServer : ipLookupDefaults.dnsServer,
  };
}

function segmented(
  options: [string, string][],
  value: string,
  onSelect: (value: string) => void,
): HTMLDivElement {
  const group = el("div", "segmented");
  const buttons: HTMLButtonElement[] = [];
  for (const [optionValue, label] of options) {
    const button = el("button", optionValue === value ? "active" : "", label);
    button.type = "button";
    button.addEventListener("click", () => {
      for (const item of buttons) item.classList.toggle("active", item === button);
      onSelect(optionValue);
    });
    buttons.push(button);
    group.append(button);
  }
  return group;
}

function settingsRow(label: string, controlNode: HTMLElement, description: string): HTMLDivElement {
  const row = el("div", "settings-row");
  row.append(
    el("div", "settings-name", label),
    controlNode,
    el("div", "settings-description", description),
  );
  return row;
}

function control(element: HTMLElement): HTMLDivElement {
  const wrapper = el("div", "settings-control");
  wrapper.append(element);
  return wrapper;
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Trim a URL line like "https://tool.chinaz.com/tools/x.aspx" to its host. */
function trimToHost(line: string): string {
  const trimmed = line.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).host || trimmed;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

type LookupResult = {
  ip?: string;
  country?: string;
  region?: string;
  city?: string;
  adminCode?: string;
  owner?: string;
  isp?: string;
  latitude?: string;
  longitude?: string;
};

type LookupOutput = {
  input: string;
  results: LookupResult[];
};

/** Field display order for one result group; empty fields are skipped. */
const resultLabels: [keyof LookupResult, string][] = [
  ["country", "国家"],
  ["region", "省/州"],
  ["city", "城市"],
  ["adminCode", "行政区码"],
  ["owner", "所有者"],
  ["isp", "运营商"],
  ["latitude", "纬度"],
  ["longitude", "经度"],
];

export function renderIpLookupTool(state: AppState, id: string): DocumentFragment {
  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view");

  const header = el("div", "tool-header");
  const back = el("button", "back-button", "← 返回");
  back.type = "button";
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "IP 查询"));

  const intro = el(
    "div",
    "tool-intro",
    "输入 IPv4 / IPv6 或域名查询归属地；网址会自动裁剪成域名",
  );

  const inputRow = el("div", "ip-input-row");
  const input = el("input", "ip-input");
  input.type = "text";
  input.placeholder = "如 1.1.1.1 / 2606:4700::1111 / example.com";
  input.spellcheck = false;
  const lookupButton = el("button", "tool-action primary", "查询");
  lookupButton.type = "button";
  const settingsButton = el("button", "tool-action ghost", "设置");
  settingsButton.type = "button";
  inputRow.append(input, lookupButton, settingsButton);

  const resultLabel = el("div", "result-label", "查询结果：");
  const output = el("div", "ip-result empty");
  output.dataset.placeholder = "查询结果";

  const error = el("div", "tool-error");
  error.setAttribute("role", "alert");

  let settings: IpLookupSettings = { ...ipLookupDefaults };
  void Toolbox.getSettings(id).then((raw) => {
    settings = readIpLookupSettings(raw as Record<string, unknown>);
  });

  function renderResults(data: LookupOutput): void {
    output.replaceChildren();
    output.classList.toggle("empty", data.results.length === 0);
    for (const result of data.results) {
      const group = el("div", "ip-result-group");
      group.append(el("div", "ip-result-ip", result.ip ?? data.input));
      const fields = el("div", "ip-result-fields");
      for (const [key, label] of resultLabels) {
        const value = result[key];
        if (!value) continue;
        const row = el("div", "ip-result-field");
        row.append(el("span", "ip-result-label", label), el("span", "ip-result-value", value));
        fields.append(row);
      }
      if (fields.childNodes.length > 0) group.append(fields);
      output.append(group);
    }
  }

  async function runLookup(): Promise<void> {
    error.textContent = "";
    // 网址原地裁剪成域名后再查询。
    input.value = trimToHost(input.value);
    try {
      const result = await Toolbox.runTool(id, { action: "lookup", text: input.value });
      renderResults(JSON.parse(result.text) as LookupOutput);
    } catch (cause) {
      error.textContent = errorMessage(cause);
    }
  }
  lookupButton.addEventListener("click", () => void runLookup());
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void runLookup();
    }
  });

  function openSettings(): void {
    const overlay = document.querySelector<HTMLElement>("#settings-overlay");
    if (!overlay) return;
    const panel = el("div", "settings-panel");
    const close = el("button", "settings-close", "×");
    close.type = "button";
    const heading = el("h3", "settings-title", "IP 查询设置");
    const rows = el("div", "settings-rows");

    const update: SettingsUpdate<IpLookupSettings> = (key, value) => {
      settings = { ...settings, [key]: value };
      void Toolbox.setSettings(id, { ...settings } as Record<string, unknown>);
    };

    // 结果语言：即时保存。
    const languageControl = control(
      segmented(
        [
          ["cn", "中文"],
          ["en", "英文"],
        ],
        settings.language,
        (value) => update("language", value),
      ),
    );

    // 自定义 DNS：本地暂存，测试通过后才保存。
    const dnsControl = el("div", "settings-control");
    const dnsRow = el("div", "settings-inline");
    const dnsInput = el("input", "ip-dns-input");
    dnsInput.type = "text";
    dnsInput.placeholder = "留空使用系统 DNS";
    dnsInput.value = settings.dnsServer;
    const testButton = el("button", "tool-action", "测试");
    testButton.type = "button";
    const dnsStatus = el("span", "settings-status", "");
    dnsRow.append(dnsInput, testButton);
    dnsControl.append(dnsRow, dnsStatus);

    testButton.addEventListener("click", () => {
      const pending = dnsInput.value.trim();
      dnsStatus.textContent = "测试中…";
      void Toolbox.runTool(id, { action: "testDns", text: "", options: { dnsServer: pending } })
        .then((result) => {
          update("dnsServer", pending);
          dnsStatus.textContent = `✓ 可用，已保存（解析到 ${result.text}）`;
        })
        .catch((cause) => {
          dnsStatus.textContent = `✗ ${errorMessage(cause)}，未保存`;
        });
    });

    // IP 库版本 / 更新 IP 库。
    const shaText = el("span", "settings-value", "加载中…");
    const dbRow = el("div", "settings-inline");
    const updateButton = el("button", "tool-action", "更新");
    updateButton.type = "button";
    const updateTime = el("span", "settings-status", "");
    dbRow.append(updateTime, updateButton);

    async function refreshDbInfo(serverText?: string): Promise<void> {
      try {
        const result = await Toolbox.runTool(id, { action: "dbInfo", text: "" });
        const info = JSON.parse(result.text) as DbInfo;
        shaText.textContent = info.sha256 ? info.sha256.slice(0, 16) : "IP 库未下载";
        updateTime.textContent = serverText ?? (info.updatedAt ? `上次成功更新：${info.updatedAt}` : "从未更新");
      } catch (cause) {
        shaText.textContent = "获取失败";
        updateTime.textContent = errorMessage(cause);
      }
    }

    updateButton.addEventListener("click", () => {
      updateButton.disabled = true;
      updateButton.textContent = "更新中…";
      updateTime.textContent = "";
      void Toolbox.runTool(id, { action: "update", text: "" })
        .then((result) => void refreshDbInfo(result.text))
        .catch((cause) => {
          updateTime.textContent = `更新失败：${errorMessage(cause)}`;
        })
        .finally(() => {
          updateButton.disabled = false;
          updateButton.textContent = "更新";
        });
    });

    void refreshDbInfo();

    rows.append(
      settingsRow("结果语言", languageControl, "设置 IP 库查询结果的语言，默认中文。"),
      settingsRow(
        "自定义 DNS",
        dnsControl,
        "留空使用系统 DNS。host[:端口] 按普通 53 处理，host:853 走 DoT，https:// 开头走 DoH。测试通过后才会保存。",
      ),
      settingsRow("IP 库版本", control(shaText), "本地 IP 库文件的 sha256 指纹（前 16 位）。"),
      settingsRow(
        "更新 IP 库",
        control(dbRow),
        "先比对远端 sha256sum，一致则跳过；不一致才下载，校验通过后替换本地文件。",
      ),
    );

    panel.append(close, heading, rows);
    overlay.replaceChildren(panel);
    close.addEventListener("click", () => overlay.replaceChildren());
    overlay.onclick = (event) => {
      if (event.target === overlay) overlay.replaceChildren();
    };
  }
  settingsButton.addEventListener("click", openSettings);

  section.append(header, intro, inputRow, resultLabel, output, error);
  fragment.append(section);
  return fragment;
}
