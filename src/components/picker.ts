import type { AppState } from "../store";

function group(title: string): HTMLDivElement {
  const container = document.createElement("div");
  container.className = "picker-group";
  const heading = document.createElement("div");
  heading.className = "picker-group-title";
  heading.textContent = title;
  container.append(heading);
  return container;
}

export function renderPicker(mount: HTMLElement, state: AppState): void {
  if (!state.pickerOpen) {
    mount.replaceChildren();
    return;
  }

  const panel = document.createElement("div");
  panel.className = "picker";

  const heading = document.createElement("h2");
  heading.className = "picker-title";
  heading.textContent = "选择我的工具";

  const hint = document.createElement("p");
  hint.className = "picker-hint";
  hint.textContent = "勾选要显示在首页的工具，取消勾选即可移除。";

  const list = document.createElement("div");
  list.className = "picker-list";
  const favorites = new Set(state.state.favorites);

  for (const category of state.categories) {
    const container = group(category.name);
    for (const tool of state.tools) {
      if (tool.category !== category.id) continue;
      const row = document.createElement("label");
      row.className = "picker-row";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = tool.id;
      checkbox.checked = favorites.has(tool.id);
      checkbox.dataset.toolId = tool.id;
      const label = document.createElement("span");
      label.textContent = tool.title;
      row.append(checkbox, label);
      container.append(row);
    }
    list.append(container);
  }

  const actions = document.createElement("div");
  actions.className = "picker-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.dataset.action = "cancel";
  cancel.textContent = "取消";
  const confirm = document.createElement("button");
  confirm.type = "button";
  confirm.className = "primary";
  confirm.dataset.action = "confirm";
  confirm.textContent = "确定";
  actions.append(cancel, confirm);

  panel.append(heading, hint, list, actions);
  mount.replaceChildren(panel);
}
