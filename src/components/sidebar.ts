import type { AppState } from "../store";

function navButton(label: string, icon: string, active: boolean, compact: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = active ? "nav-item active" : "nav-item";
  if (compact) button.title = label;
  const iconElement = document.createElement("span");
  iconElement.className = "nav-icon";
  iconElement.textContent = icon;
  const labelElement = document.createElement("span");
  labelElement.className = "nav-label";
  labelElement.textContent = label;
  button.append(iconElement, labelElement);
  return button;
}

export function renderSidebar(mount: HTMLElement, state: AppState): void {
  const home = navButton("首页", "⌂", state.route.kind === "home", state.sidebarCompact);
  home.dataset.nav = "home";
  const items: HTMLElement[] = [home];

  for (const category of state.categories) {
    const active = state.route.kind === "category" && state.route.id === category.id;
    const item = navButton(category.name, category.icon, active, state.sidebarCompact);
    item.dataset.category = category.id;
    items.push(item);
  }

  mount.replaceChildren(...items);
}
