import { toolCard } from "../components/card";
import type { AppState } from "../store";

export function renderCategory(state: AppState, categoryID: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const section = document.createElement("section");
  section.className = "section";
  const heading = document.createElement("h2");
  heading.className = "section-title";
  heading.textContent = state.categories.find((category) => category.id === categoryID)?.name ?? "工具";
  const grid = document.createElement("div");
  grid.className = "grid";

  const tools = state.tools.filter((tool) => tool.category === categoryID);
  if (tools.length === 0) {
    const hint = document.createElement("p");
    hint.className = "empty-hint";
    hint.textContent = "这个分类下还没有工具。";
    section.append(heading, hint);
  } else {
    for (const tool of tools) grid.append(toolCard(tool));
    section.append(heading, grid);
  }

  fragment.append(section);
  return fragment;
}
