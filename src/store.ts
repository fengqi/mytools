import { Toolbox, type Category, type State, type Tool } from "./mygo";

export type ListRoute = { kind: "home" } | { kind: "category"; id: string };
export type Route = ListRoute | { kind: "tool"; id: string };

export const SIDEBAR_DEFAULT_WIDTH = 216;
export const SIDEBAR_MIN_WIDTH = 56;
export const SIDEBAR_MAX_WIDTH = 360;
export const SIDEBAR_COMPACT_WIDTH = 116;

export type AppState = {
  categories: Category[];
  tools: Tool[];
  state: State;
  route: Route;
  previousListRoute: ListRoute;
  pickerOpen: boolean;
  sidebarWidth: number;
  sidebarCompact: boolean;
};

type Listener = () => void;

class Store {
  private current: AppState = {
    categories: [],
    tools: [],
    state: { favorites: [], usage: {} },
    route: { kind: "home" },
    previousListRoute: { kind: "home" },
    pickerOpen: false,
    sidebarWidth: SIDEBAR_DEFAULT_WIDTH,
    sidebarCompact: false,
  };
  private listeners = new Set<Listener>();

  get(): AppState {
    return this.current;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  async load(): Promise<void> {
    const [categories, tools, state] = await Promise.all([
      Toolbox.listCategories(),
      Toolbox.listTools(),
      Toolbox.getState(),
    ]);
    this.current = { ...this.current, categories, tools, state };
    this.notify();
  }

  navigate(route: Route): void {
    const same =
      route.kind === "home"
        ? this.current.route.kind === "home"
        : route.kind === "category"
          ? this.current.route.kind === "category" && this.current.route.id === route.id
          : this.current.route.kind === "tool" && this.current.route.id === route.id;
    if (same) return;
    this.current = {
      ...this.current,
      route,
      previousListRoute: route.kind === "tool" ? this.current.previousListRoute : route,
    };
    this.notify();
  }

  async openTool(id: string): Promise<void> {
    const state = await Toolbox.recordUse(id);
    const previousListRoute =
      this.current.route.kind === "tool" ? this.current.previousListRoute : this.current.route;
    this.current = { ...this.current, state, route: { kind: "tool", id }, previousListRoute };
    this.notify();
  }

  backFromTool(): void {
    this.navigate(this.current.previousListRoute);
  }

  openPicker(): void {
    if (this.current.pickerOpen) return;
    this.current = { ...this.current, pickerOpen: true };
    this.notify();
  }

  closePicker(): void {
    if (!this.current.pickerOpen) return;
    this.current = { ...this.current, pickerOpen: false };
    this.notify();
  }

  async setFavorites(ids: string[]): Promise<void> {
    const state = await Toolbox.setFavorites(ids);
    this.current = { ...this.current, state, pickerOpen: false };
    this.notify();
  }

  async removeFavorite(id: string): Promise<void> {
    await this.setFavorites(this.current.state.favorites.filter((item) => item !== id));
  }

  async recordUse(id: string): Promise<void> {
    const state = await Toolbox.recordUse(id);
    this.current = { ...this.current, state };
    this.notify();
  }

  setSidebarWidth(width: number): void {
    const clamped = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.round(width)));
    const compact = clamped < SIDEBAR_COMPACT_WIDTH;
    if (clamped === this.current.sidebarWidth && compact === this.current.sidebarCompact) return;
    this.current = { ...this.current, sidebarWidth: clamped, sidebarCompact: compact };
    this.notify();
  }
}

export const store = new Store();
