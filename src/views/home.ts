import { addCard, toolCard } from "../components/card";
import type { AppState } from "../store";

let observer: ResizeObserver | undefined;
let lastWidth = 0;

function section(title: string): { element: HTMLElement; body: HTMLElement } {
  const element = document.createElement("section");
  element.className = "section";
  const heading = document.createElement("h2");
  heading.className = "section-title";
  heading.textContent = title;
  const body = document.createElement("div");
  element.append(heading, body);
  return { element, body };
}

function syncAddCard(grid: HTMLElement): void {
  grid.querySelector("[data-add-card]")?.remove();
  const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
  const cards = grid.querySelectorAll(".tool-card").length;
  if (cards === 0 || cards % Math.max(columns, 1) !== 0) {
    const card = addCard();
    card.dataset.addCard = "";
    grid.append(card);
  }
}

export function renderHome(state: AppState): DocumentFragment {
  observer?.disconnect();

  const fragment = document.createDocumentFragment();
  const favorites = section("我的工具");
  const frequent = section("常用工具");
  const favoritesGrid = document.createElement("div");
  favoritesGrid.className = "grid";
  favoritesGrid.dataset.favoritesGrid = "";

  const byID = new Map(state.tools.map((tool) => [tool.id, tool]));
  for (const id of state.state.favorites) {
    const tool = byID.get(id);
    if (tool) favoritesGrid.append(toolCard(tool, true));
  }
  favorites.body.append(favoritesGrid);

  const favoriteIDs = new Set(state.state.favorites);
  const sorted = state.tools
    .filter((tool) => !favoriteIDs.has(tool.id) && (state.state.usage[tool.id] ?? 0) > 0)
    .sort((a, b) => {
      const count = (state.state.usage[b.id] ?? 0) - (state.state.usage[a.id] ?? 0);
      return count !== 0 ? count : a.id.localeCompare(b.id);
    })
    .slice(0, 10);

  if (sorted.length === 0) {
    const hint = document.createElement("p");
    hint.className = "empty-hint";
    hint.textContent = "还没有使用记录，点一个工具试试。";
    frequent.body.append(hint);
  } else {
    const grid = document.createElement("div");
    grid.className = "grid";
    for (const tool of sorted) grid.append(toolCard(tool));
    frequent.body.append(grid);
  }

  fragment.append(favorites.element, frequent.element);

  lastWidth = 0;
  observer = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width === lastWidth) return;
    lastWidth = width;
    syncAddCard(favoritesGrid);
  });
  observer.observe(favoritesGrid);
  syncAddCard(favoritesGrid);
  return fragment;
}
