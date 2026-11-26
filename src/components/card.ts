import type { Tool } from "../mygo";

const colors = new Set(["blue", "violet", "cyan", "green", "orange", "pink"]);

export function toolCard(tool: Tool, removable = false): HTMLButtonElement {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "tool-card";
  card.dataset.toolId = tool.id;
  card.title = tool.title;

  const icon = document.createElement("span");
  icon.className = `tool-icon color-${colors.has(tool.color) ? tool.color : "blue"}`;
  if (tool.icon.startsWith("<svg")) {
    icon.innerHTML = tool.icon;
  } else {
    icon.textContent = tool.icon;
  }
  const badge = document.createElement("span");
  badge.className = "plus-badge";
  badge.textContent = "+";
  badge.setAttribute("aria-hidden", "true");
  icon.append(badge);

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = tool.title;

  const description = document.createElement("div");
  description.className = "card-desc";
  description.textContent = tool.description;

  card.append(icon, title, description);

  if (removable) {
    const remove = document.createElement("span");
    remove.className = "remove-favorite";
    remove.dataset.action = "remove-favorite";
    remove.dataset.toolId = tool.id;
    remove.textContent = "×";
    remove.title = "从我的工具移除";
    remove.setAttribute("role", "button");
    remove.setAttribute("aria-label", `从我的工具移除 ${tool.title}`);
    remove.tabIndex = 0;
    card.append(remove);
  }

  return card;
}

export function addCard(): HTMLButtonElement {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "add-card";
  card.dataset.action = "add";
  card.textContent = "+";
  card.setAttribute("aria-label", "添加我的工具");
  return card;
}
