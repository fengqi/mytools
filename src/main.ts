import { events } from "./mygo";
import { renderPicker } from "./components/picker";
import { renderSidebar } from "./components/sidebar";
import { showToast } from "./components/toast";
import { store, type AppState, type Route } from "./store";
import { renderBase64Tool } from "./views/base64";
import { renderCategory } from "./views/category";
import { cleanupJsonTool, renderJsonFormatTool } from "./views/jsonformat";
import { renderHome } from "./views/home";
import { renderHolidayCalendarTool, cleanupHolidayCalendarTool } from "./views/holidaycalendar";
import { renderHtpasswdTool } from "./views/htpasswd";
import { renderIpLookupTool } from "./views/iplookup";
import { renderPassGenTool } from "./views/passgen";
import { cleanupPortLookupTool, renderPortLookupTool } from "./views/portlookup";
import { renderTextSortTool } from "./views/textsort";
import { renderTimestampTool, cleanupTimestampTool } from "./views/timestamp";
import { renderUrlEncodeTool } from "./views/urlencode";

// Route map: each tool has its own view file; register it here.
const toolViews: Record<string, (state: AppState, id: string) => DocumentFragment> = {
  "base64": renderBase64Tool,
  "holiday-calendar": renderHolidayCalendarTool,
  "htpasswd": renderHtpasswdTool,
  "ip-lookup": renderIpLookupTool,
  "json-format": renderJsonFormatTool,
  "password-gen": renderPassGenTool,
  "port-lookup": renderPortLookupTool,
  "text-sort": renderTextSortTool,
  "timestamp": renderTimestampTool,
  "url-encode": renderUrlEncodeTool,
};

const sidebar = document.querySelector<HTMLElement>("#sidebar")!;
const resizer = document.querySelector<HTMLElement>("#resizer")!;
const content = document.querySelector<HTMLElement>("#content")!;
const overlay = document.querySelector<HTMLElement>("#overlay")!;

type Snapshot = {
  route: Route;
  state: AppState["state"];
  tools: AppState["tools"];
  pickerOpen: boolean;
  sidebarWidth: number;
  sidebarCompact: boolean;
};

function snapshot(state: AppState): Snapshot {
  return {
    route: state.route,
    state: state.state,
    tools: state.tools,
    pickerOpen: state.pickerOpen,
    sidebarWidth: state.sidebarWidth,
    sidebarCompact: state.sidebarCompact,
  };
}

let previous = snapshot(store.get());
let ready = false;

function renderContent(): void {
  cleanupTimestampTool();
  cleanupJsonTool();
  cleanupHolidayCalendarTool();
  cleanupPortLookupTool();
  const current = store.get();
  const toolView = current.route.kind === "tool" ? toolViews[current.route.id] : undefined;
  const view =
    current.route.kind === "home"
      ? renderHome(current)
      : current.route.kind === "category"
        ? renderCategory(current, current.route.id)
        : toolView
          ? toolView(current, current.route.id)
          : document.createDocumentFragment();
  content.replaceChildren(view);
  content.classList.toggle(
    "tool-fill",
    current.route.kind === "tool" && current.route.id === "json-format",
  );
}

function applySidebarLayout(): void {
  const { sidebarWidth, sidebarCompact } = store.get();
  document.documentElement.style.setProperty("--sidebar-width", `${sidebarWidth}px`);
  sidebar.classList.toggle("compact", sidebarCompact);
}

function renderAll(): void {
  applySidebarLayout();
  renderSidebar(sidebar, store.get());
  renderContent();
  renderPicker(overlay, store.get());
}

async function useTool(id: string): Promise<void> {
  const tool = store.get().tools.find((item) => item.id === id);
  if (!tool || !toolViews[id]) return;
  await store.openTool(id);
}

// Picking a tool in the tray menu opens the window straight on its page.
events.openTool.on((payload) => {
  void useTool(payload.toolId);
});

store.subscribe(() => {
  if (!ready) return;
  const current = store.get();
  const next = snapshot(current);
  if (next.route !== previous.route || next.sidebarCompact !== previous.sidebarCompact) {
    renderSidebar(sidebar, current);
  }
  if (
    next.sidebarWidth !== previous.sidebarWidth ||
    next.sidebarCompact !== previous.sidebarCompact
  ) {
    applySidebarLayout();
  }
  if (next.route !== previous.route || next.state !== previous.state || next.tools !== previous.tools) {
    renderContent();
  }
  if (next.pickerOpen !== previous.pickerOpen || next.state !== previous.state) {
    renderPicker(overlay, current);
  }
  previous = next;
});

sidebar.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest("[data-nav='home']")) {
    store.navigate({ kind: "home" });
    return;
  }
  const category = target.closest<HTMLElement>("[data-category]");
  if (category?.dataset.category) store.navigate({ kind: "category", id: category.dataset.category });
});

function endResize(event: PointerEvent): void {
  if (resizer.hasPointerCapture(event.pointerId)) resizer.releasePointerCapture(event.pointerId);
  document.body.classList.remove("resizing");
}

resizer.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  resizer.setPointerCapture(event.pointerId);
  document.body.classList.add("resizing");
});

resizer.addEventListener("pointermove", (event) => {
  if (resizer.hasPointerCapture(event.pointerId)) store.setSidebarWidth(event.clientX);
});

resizer.addEventListener("pointerup", endResize);
resizer.addEventListener("pointercancel", endResize);

content.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest("[data-action='back']")) {
    store.backFromTool();
    return;
  }
  const remove = target.closest<HTMLElement>("[data-action='remove-favorite']");
  if (remove?.dataset.toolId) {
    void store.removeFavorite(remove.dataset.toolId);
    return;
  }
  if (target.closest("[data-action='add']")) {
    store.openPicker();
    return;
  }
  const tool = target.closest<HTMLElement>("[data-tool-id]");
  if (tool?.dataset.toolId) void useTool(tool.dataset.toolId);
});

overlay.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target === overlay || target.closest("[data-action='cancel']")) {
    store.closePicker();
    return;
  }
  if (target.closest("[data-action='confirm']")) {
    const ids = Array.from(
      overlay.querySelectorAll<HTMLInputElement>("input[data-tool-id]:checked"),
    ).map((input) => input.value);
    void store.setFavorites(ids);
  }
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  if (
    target instanceof Element &&
    target.matches("[data-action='remove-favorite']") &&
    (event.key === "Enter" || event.key === " ")
  ) {
    event.preventDefault();
    const id = (target as HTMLElement).dataset.toolId;
    if (id) void store.removeFavorite(id);
    return;
  }
  if (event.key === "Escape" && store.get().pickerOpen) store.closePicker();
});

await store.load();
renderAll();
previous = snapshot(store.get());
ready = true;
