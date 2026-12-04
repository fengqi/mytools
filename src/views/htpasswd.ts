import "./htpasswd.css";
import { showToast } from "../components/toast";
import { Toolbox } from "../mygo";
import type { AppState } from "../store";

type Algorithm = "bcrypt" | "apr1" | "sha1";

type HtpasswdSettings = {
  algorithm: Algorithm;
  bcryptCost: number;
};

type GenerateOutput = {
  username: string;
  algorithm: string;
  hash: string;
  entry: string;
};

type VerifyOutput = {
  valid: boolean;
  username?: string;
  algorithm: string;
  detail: string;
};

const defaults: HtpasswdSettings = {
  algorithm: "bcrypt",
  bcryptCost: 10,
};

const MIN_COST = 4;
const MAX_COST = 17;

const algoMeta: Record<Algorithm, { label: string; badge: string; hint: string }> = {
  bcrypt: {
    label: "bcrypt（推荐）",
    badge: "bcrypt",
    hint: "输出 $2a$ 前缀，抗暴力破解能力强，推荐用于 Apache 2.4+ / Nginx / Caddy",
  },
  apr1: {
    label: "APR1-MD5",
    badge: "APR1-MD5",
    hint: "输出 $apr1$ 前缀，Apache 加盐 MD5，Nginx / Apache 全平台原生兼容",
  },
  sha1: {
    label: "SHA-1",
    badge: "SHA-1",
    hint: "输出 {SHA} 前缀，无盐哈希（相同密码密文一致），仅用于兼容旧系统",
  },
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

function clampCost(value: number): number {
  if (!Number.isFinite(value)) return defaults.bcryptCost;
  return Math.min(MAX_COST, Math.max(MIN_COST, Math.round(value)));
}

function readSettings(raw: Record<string, unknown>): HtpasswdSettings {
  const rawAlgo = raw.algorithm;
  const algorithm: Algorithm =
    rawAlgo === "bcrypt" || rawAlgo === "apr1" || rawAlgo === "sha1" ? rawAlgo : defaults.algorithm;
  const rawCost = raw.bcryptCost;
  const bcryptCost =
    typeof rawCost === "number" && Number.isFinite(rawCost)
      ? clampCost(rawCost)
      : defaults.bcryptCost;
  return { algorithm, bcryptCost };
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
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

function createSvg(paths: Array<{ tag: "path" | "rect" | "circle"; attrs: Record<string, string> }>): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  for (const item of paths) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", item.tag);
    for (const [key, value] of Object.entries(item.attrs)) {
      node.setAttribute(key, value);
    }
    node.setAttribute("fill", "none");
    node.setAttribute("stroke", "currentColor");
    node.setAttribute("stroke-width", "1.8");
    node.setAttribute("stroke-linecap", "round");
    node.setAttribute("stroke-linejoin", "round");
    svg.append(node);
  }
  return svg;
}

function eyeIcon(visible: boolean): SVGElement {
  if (visible) {
    return createSvg([
      { tag: "path", attrs: { d: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" } },
      { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } },
    ]);
  }
  return createSvg([
    { tag: "path", attrs: { d: "M3 3l18 18" } },
    { tag: "path", attrs: { d: "M10.6 10.6a3 3 0 0 0 4.2 4.2" } },
    { tag: "path", attrs: { d: "M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.3 4.3" } },
    { tag: "path", attrs: { d: "M6.6 6.6A16.5 16.5 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.1-.8" } },
  ]);
}

function randomIcon(): SVGElement {
  return createSvg([
    {
      tag: "path",
      attrs: {
        d: "M12 4a8 8 0 0 1 7.4 5M12 20a8 8 0 0 1-7.4-5M19.4 9v-4M19.4 9h-4M4.6 15v4M4.6 15h4",
      },
    },
  ]);
}

function renderEntrySpan(target: HTMLElement, username: string, hash: string): void {
  target.replaceChildren(
    el("span", "ht-out-user", username),
    el("span", "ht-out-sep", ":"),
    el("span", "ht-out-hash", hash),
  );
}

function createPasswordField(
  placeholder: string,
  withRandom: boolean,
  onRandom?: () => void,
): { wrapper: HTMLDivElement; input: HTMLInputElement; setVisible: (visible: boolean) => void } {
  const wrapper = el("div", withRandom ? "ht-pw-wrap" : "ht-pw-wrap single-btn");
  const input = el("input", "ht-input");
  input.type = "password";
  input.placeholder = placeholder;
  input.autocomplete = "off";
  input.spellcheck = false;

  const actions = el("div", "ht-pw-actions");
  const toggleBtn = el("button", "ht-field-btn");
  toggleBtn.type = "button";

  let visible = false;
  const setVisible = (next: boolean): void => {
    visible = next;
    input.type = visible ? "text" : "password";
    toggleBtn.title = visible ? "隐藏密码" : "显示密码";
    toggleBtn.replaceChildren(eyeIcon(visible));
  };
  setVisible(false);
  toggleBtn.addEventListener("click", () => setVisible(!visible));
  actions.append(toggleBtn);

  if (withRandom && onRandom) {
    const randBtn = el("button", "ht-field-btn");
    randBtn.type = "button";
    randBtn.title = "生成随机密码";
    randBtn.append(randomIcon());
    randBtn.addEventListener("click", onRandom);
    actions.append(randBtn);
  }

  wrapper.append(input, actions);
  return { wrapper, input, setVisible };
}

export function renderHtpasswdTool(state: AppState, id: string): DocumentFragment {
  document.querySelector("#settings-overlay")?.replaceChildren();

  const tool = state.tools.find((item) => item.id === id);
  const fragment = document.createDocumentFragment();
  const section = el("section", "section tool-view ht-view");

  const header = el("div", "tool-header");
  const back = el("button", "back-button", "← 返回");
  back.type = "button";
  back.dataset.action = "back";
  header.append(back, el("h2", "section-title", tool?.title ?? "htpasswd 密码生成"));

  const intro = el("div", "tool-intro", "生成与校验 Apache / Nginx Basic Auth 密码条目（username:hash）");

  // 顶部模式切换：生成 / 校验
  const modeTabs = el("div", "segmented ht-tabs");
  const genTab = el("button", "active", "生成条目");
  genTab.type = "button";
  const verifyTab = el("button", "", "校验密码");
  verifyTab.type = "button";
  modeTabs.append(genTab, verifyTab);

  // ========== 生成面板 ==========
  const generatePane = el("div", "ht-view");

  const formCard = el("div", "ht-card");
  const formGrid = el("div", "ht-form-grid");

  const userField = el("div", "ht-field");
  userField.append(el("label", "ht-label", "用户名"));
  const usernameInput = el("input", "ht-input");
  usernameInput.type = "text";
  usernameInput.placeholder = "例如 admin";
  usernameInput.autocomplete = "off";
  usernameInput.spellcheck = false;
  userField.append(usernameInput);

  const pwField = el("div", "ht-field");
  pwField.append(el("label", "ht-label", "密码"));
  const pwControl = createPasswordField("输入密码或点击右侧随机生成", true, () => {
    void Toolbox.runTool(id, { action: "random", text: "" })
      .then((res) => {
        pwControl.input.value = res.text;
        pwControl.setVisible(true);
        genError.textContent = "";
      })
      .catch((cause) => {
        genError.textContent = errorMessage(cause);
      });
  });
  pwField.append(pwControl.wrapper);
  formGrid.append(userField, pwField);

  // 算法与 Cost 配置
  const algoSection = el("div", "ht-algo-section");
  const algoRow = el("div", "ht-algo-row");
  const algoGroup = el("div", "ht-algo-group");
  algoGroup.append(el("span", "ht-label", "加密算法"));

  const algoSegmented = el("div", "segmented");
  const algoButtons = new Map<Algorithm, HTMLButtonElement>();
  (["bcrypt", "apr1", "sha1"] as Algorithm[]).forEach((key) => {
    const btn = el("button", "", algoMeta[key].label);
    btn.type = "button";
    btn.addEventListener("click", () => {
      if (settings.algorithm !== key) updateSettings({ algorithm: key });
    });
    algoButtons.set(key, btn);
    algoSegmented.append(btn);
  });
  algoGroup.append(algoSegmented);

  const costGroup = el("div", "ht-cost-group");
  costGroup.append(el("span", "ht-label", "Cost 强度"));
  const costStepper = el("div", "ht-stepper");
  const costInput = el("input", "ht-input");
  costInput.type = "number";
  costInput.min = String(MIN_COST);
  costInput.max = String(MAX_COST);
  costInput.value = String(defaults.bcryptCost);
  const costBtns = el("div", "ht-stepper-btns");
  const costUp = el("button", "ht-stepper-btn", "▲");
  costUp.type = "button";
  costUp.title = "加 1";
  const costDown = el("button", "ht-stepper-btn", "▼");
  costDown.type = "button";
  costDown.title = "减 1";
  costBtns.append(costUp, costDown);
  costStepper.append(costInput, costBtns);
  const costNote = el("span", "ht-hint", "推荐 10");
  costGroup.append(costStepper, costNote);

  algoRow.append(algoGroup, costGroup);
  const algoHint = el("div", "ht-hint", algoMeta.bcrypt.hint);
  algoSection.append(algoRow, algoHint);

  const genActions = el("div", "ht-actions");
  const generateBtn = el("button", "tool-action primary", "生成条目");
  generateBtn.type = "button";
  const genError = el("div", "ht-error");
  genError.setAttribute("role", "alert");
  genActions.append(generateBtn, genError);

  formCard.append(formGrid, algoSection, genActions);

  // 当前结果卡片
  const resultCard = el("div", "ht-card");
  const resultHead = el("div", "ht-card-head");
  const resultTitleRow = el("div", "ht-card-title-row");
  resultTitleRow.append(el("span", "ht-card-title", "当前结果"));
  const resultBadge = el("span", "ht-badge ht-hidden");
  resultTitleRow.append(resultBadge);

  const resultOps = el("div", "ht-head-actions");
  const copyEntryBtn = el("button", "ht-btn-sm primary", "复制整行");
  copyEntryBtn.type = "button";
  copyEntryBtn.disabled = true;
  const copyHashBtn = el("button", "ht-btn-sm", "仅复制哈希");
  copyHashBtn.type = "button";
  copyHashBtn.disabled = true;
  resultOps.append(copyEntryBtn, copyHashBtn);
  resultHead.append(resultTitleRow, resultOps);

  const outputBox = el("div", "ht-output-box");
  outputBox.append(el("span", "ht-output-empty", "输入用户名和密码后点击「生成条目」"));
  resultCard.append(resultHead, outputBox);

  // htpasswd 多用户清单卡片
  const listCard = el("div", "ht-card ht-hidden");
  const listHead = el("div", "ht-card-head");
  const listTitleRow = el("div", "ht-card-title-row");
  listTitleRow.append(el("span", "ht-card-title", "htpasswd 清单"));
  const listCountBadge = el("span", "ht-badge", "0 条");
  listTitleRow.append(listCountBadge);

  const listOps = el("div", "ht-head-actions");
  const copyAllBtn = el("button", "ht-btn-sm primary", "复制全部");
  copyAllBtn.type = "button";
  const clearListBtn = el("button", "ht-btn-sm", "清空");
  clearListBtn.type = "button";
  listOps.append(copyAllBtn, clearListBtn);
  listHead.append(listTitleRow, listOps);

  const entryList = el("div", "ht-list");
  const nginxTip = el("div", "ht-tip");
  nginxTip.append(
    document.createTextNode("Nginx 示例："),
    el("code", undefined, 'auth_basic "Restricted"; auth_basic_user_file /etc/nginx/.htpasswd;'),
  );
  listCard.append(listHead, entryList, nginxTip);

  generatePane.append(formCard, resultCard, listCard);

  // ========== 校验面板 ==========
  const verifyPane = el("div", "ht-view ht-hidden");
  const verifyCard = el("div", "ht-card");
  const verifyFields = el("div", "ht-verify-fields");

  const entryField = el("div", "ht-field");
  entryField.append(el("label", "ht-label", "htpasswd 条目或哈希字符串"));
  const verifyEntryInput = el("input", "ht-input ht-mono");
  verifyEntryInput.type = "text";
  verifyEntryInput.placeholder = "例如 admin:$2a$10$... 或 $apr1$... 或 {SHA}...";
  verifyEntryInput.autocomplete = "off";
  verifyEntryInput.spellcheck = false;
  entryField.append(verifyEntryInput);

  const verifyPwField = el("div", "ht-field");
  verifyPwField.append(el("label", "ht-label", "明文密码"));
  const verifyPwControl = createPasswordField("输入要验证的明文密码", false);
  verifyPwField.append(verifyPwControl.wrapper);

  verifyFields.append(entryField, verifyPwField);

  const verifyActions = el("div", "ht-actions");
  const verifyBtn = el("button", "tool-action primary", "验证匹配");
  verifyBtn.type = "button";
  const verifyError = el("div", "ht-error");
  verifyError.setAttribute("role", "alert");
  verifyActions.append(verifyBtn, verifyError);

  verifyCard.append(verifyFields, verifyActions);

  const verifyResultBox = el("div", "ht-verify-box ht-hidden");
  const verifyStatus = el("div", "ht-verify-status");
  const verifyMeta = el("div", "ht-verify-meta");
  verifyResultBox.append(verifyStatus, verifyMeta);

  verifyPane.append(verifyCard, verifyResultBox);

  // ========== 状态与交互 ==========
  let settings: HtpasswdSettings = { ...defaults };
  let currentOutput: GenerateOutput | null = null;
  let entries: GenerateOutput[] = [];
  let running = false;

  function syncSettingsUI(): void {
    for (const [key, btn] of algoButtons) {
      btn.classList.toggle("active", key === settings.algorithm);
    }
    const isBcrypt = settings.algorithm === "bcrypt";
    costGroup.classList.toggle("ht-hidden", !isBcrypt);
    costInput.value = String(settings.bcryptCost);
    if (settings.bcryptCost >= 14) {
      costNote.textContent = "计算耗时较长";
      costNote.classList.add("warn");
    } else {
      costNote.textContent = "推荐 10";
      costNote.classList.remove("warn");
    }
    algoHint.textContent = algoMeta[settings.algorithm].hint;
  }

  function updateSettings(next: Partial<HtpasswdSettings>): void {
    settings = { ...settings, ...next };
    syncSettingsUI();
    void Toolbox.setSettings(id, { ...settings }).catch(() => undefined);
  }

  function renderEntries(): void {
    entryList.replaceChildren();
    listCard.classList.toggle("ht-hidden", entries.length === 0);
    listCountBadge.textContent = `${entries.length} 条`;

    entries.forEach((item, index) => {
      const row = el("div", "ht-entry-row");
      const text = el("div", "ht-entry-text");
      renderEntrySpan(text, item.username, item.hash);

      const ops = el("div", "ht-entry-ops");
      const copyBtn = el("button", "ht-btn-sm", "复制");
      copyBtn.type = "button";
      copyBtn.addEventListener("click", () => {
        void copyText(item.entry).then(() => showToast("已复制"));
      });
      const removeBtn = el("button", "ht-btn-sm", "×");
      removeBtn.type = "button";
      removeBtn.title = "移除";
      removeBtn.addEventListener("click", () => {
        entries.splice(index, 1);
        renderEntries();
      });

      ops.append(copyBtn, removeBtn);
      row.append(text, ops);
      entryList.append(row);
    });
  }

  function upsertEntry(item: GenerateOutput): void {
    const idx = entries.findIndex((existing) => existing.username === item.username);
    if (idx >= 0) {
      entries[idx] = item;
    } else {
      entries.push(item);
    }
    renderEntries();
  }

  async function runGenerate(): Promise<void> {
    if (running) return;
    genError.textContent = "";
    running = true;
    generateBtn.disabled = true;
    const prevLabel = generateBtn.textContent;
    generateBtn.textContent = "生成中…";

    try {
      const res = await Toolbox.runTool(id, {
        action: "generate",
        text: pwControl.input.value,
        options: {
          username: usernameInput.value,
          algorithm: settings.algorithm,
          bcryptCost: settings.bcryptCost,
        },
      });
      const parsed = JSON.parse(res.text) as GenerateOutput;
      currentOutput = parsed;
      renderEntrySpan(outputBox, parsed.username, parsed.hash);
      const algoKey = parsed.algorithm as Algorithm;
      resultBadge.textContent =
        algoKey === "bcrypt"
          ? `bcrypt · cost ${settings.bcryptCost}`
          : (algoMeta[algoKey]?.badge ?? parsed.algorithm);
      resultBadge.classList.remove("ht-hidden");
      copyEntryBtn.disabled = false;
      copyHashBtn.disabled = false;
      upsertEntry(parsed);
    } catch (cause) {
      genError.textContent = errorMessage(cause);
    } finally {
      running = false;
      generateBtn.disabled = false;
      generateBtn.textContent = prevLabel;
    }
  }

  async function runVerify(): Promise<void> {
    verifyError.textContent = "";
    verifyResultBox.classList.add("ht-hidden");
    verifyBtn.disabled = true;
    try {
      const res = await Toolbox.runTool(id, {
        action: "verify",
        text: verifyPwControl.input.value,
        options: { entry: verifyEntryInput.value },
      });
      const parsed = JSON.parse(res.text) as VerifyOutput;
      verifyResultBox.classList.remove("ht-hidden", "valid", "invalid");
      verifyResultBox.classList.add(parsed.valid ? "valid" : "invalid");
      verifyStatus.textContent = parsed.valid ? "✓ 密码匹配" : "✗ 密码不匹配";

      const metaParts: string[] = [];
      if (parsed.username) metaParts.push(`用户：${parsed.username}`);
      const algoLabel = algoMeta[parsed.algorithm as Algorithm]?.badge ?? parsed.algorithm;
      metaParts.push(`算法：${algoLabel}`);
      if (parsed.detail && parsed.detail !== algoLabel) metaParts.push(parsed.detail);
      verifyMeta.textContent = metaParts.join(" · ");
    } catch (cause) {
      verifyError.textContent = errorMessage(cause);
    } finally {
      verifyBtn.disabled = false;
    }
  }

  // 模式切换
  function switchMode(mode: "generate" | "verify"): void {
    const isGenerate = mode === "generate";
    genTab.classList.toggle("active", isGenerate);
    verifyTab.classList.toggle("active", !isGenerate);
    generatePane.classList.toggle("ht-hidden", !isGenerate);
    verifyPane.classList.toggle("ht-hidden", isGenerate);
  }
  genTab.addEventListener("click", () => switchMode("generate"));
  verifyTab.addEventListener("click", () => {
    if (currentOutput && !verifyEntryInput.value.trim()) {
      verifyEntryInput.value = currentOutput.entry;
    }
    switchMode("verify");
  });

  // Cost 步进与输入
  const stepCost = (delta: number): void => {
    const next = clampCost(Number(costInput.value) + delta);
    if (next !== settings.bcryptCost) updateSettings({ bcryptCost: next });
    else costInput.value = String(next);
  };
  costUp.addEventListener("click", () => stepCost(1));
  costDown.addEventListener("click", () => stepCost(-1));
  costInput.addEventListener("input", () => {
    const val = Number(costInput.value);
    if (Number.isFinite(val) && val >= MIN_COST && val <= MAX_COST) {
      updateSettings({ bcryptCost: Math.round(val) });
    }
  });
  costInput.addEventListener("blur", () => {
    const clamped = clampCost(Number(costInput.value));
    costInput.value = String(clamped);
    if (clamped !== settings.bcryptCost) updateSettings({ bcryptCost: clamped });
  });

  // 按钮与回车事件
  generateBtn.addEventListener("click", () => void runGenerate());
  for (const input of [usernameInput, pwControl.input]) {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        void runGenerate();
      }
    });
  }

  copyEntryBtn.addEventListener("click", () => {
    if (!currentOutput) return;
    void copyText(currentOutput.entry).then(() => showToast("已复制整行"));
  });
  copyHashBtn.addEventListener("click", () => {
    if (!currentOutput) return;
    void copyText(currentOutput.hash).then(() => showToast("已复制哈希"));
  });

  copyAllBtn.addEventListener("click", () => {
    if (entries.length === 0) return;
    const content = entries.map((item) => item.entry).join("\n");
    void copyText(content).then(() => showToast(`已复制 ${entries.length} 条记录`));
  });
  clearListBtn.addEventListener("click", () => {
    entries = [];
    renderEntries();
  });

  verifyBtn.addEventListener("click", () => void runVerify());
  for (const input of [verifyEntryInput, verifyPwControl.input]) {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        void runVerify();
      }
    });
  }

  section.append(header, intro, modeTabs, generatePane, verifyPane);
  fragment.append(section);

  syncSettingsUI();
  void Toolbox.getSettings(id)
    .then((raw) => {
      settings = readSettings(raw as Record<string, unknown>);
      syncSettingsUI();
    })
    .catch(() => undefined);

  return fragment;
}
