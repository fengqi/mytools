# MyTools

[中文 README](./README.md)

A desktop collection of small utilities built with [MyGo](https://github.com/egoist/mygo). Go owns the tool logic and persisted state; the frontend is plain TypeScript + DOM, with no React or Vue.

**Base64 encode/decode**, **UrlEncode encode/decode**, **timestamp formatting**, **JSON formatting**, **text sorting**, **IP lookup** and the **holiday calendar** are fully implemented so far. The other 10 tools are registered from their own Go packages and return "该工具待实现" ("tool not implemented yet") from their own `Run` methods.

## Features

- Left navigation: home plus four categories; resizable, collapsing to icons with name tooltips when too narrow.
- Tool cards: icon, title and description. The home view shows "My Tools" and "Frequently Used" with deduplication.
- Favorites: add through the `+` picker; remove with the hover `×` button when a row is full.
- Frequently used tools: sorted by usage count, capped at 10. The tray menu merges favorites and usage into the same top-10 list.
- Tray: closing the window hides it to the tray; the menu offers "Open My Tools", "Quit" and tool shortcuts.
- Settings: persisted per tool ID. Base64 and UrlEncode settings save immediately from the dialog without a confirm step.
- Timestamp: live current timestamp plus single and batch conversions; units and timezones are switched locally and never persisted.
- JSON formatting: one large in-place editor with format/validate, minify, one-layer escape/unescape, Unicode ↔ Chinese, and configurable indentation.
- IP lookup: single IPv4/IPv6/domain lookup (URLs are trimmed to their host automatically); results render as one field-per-line group (country, region, city, owner, ISP, latitude, longitude), one group per resolved address. Domain resolution uses the system DNS by default, or a custom DNS server recognized by format (host[:port] → plain 53, host:853 → DoT, https://… → DoH); the server is saved only after a successful "Test". The ipip city.ipdb database lives in the user data directory; the settings dialog shows the database sha and last successful update time, and "Update database" compares the remote sha256sum first, only downloading when it differs and verifying again before replacing.
- Holiday calendar: a monthly calendar with lunar dates, the 24 solar terms and festivals as sub labels (festivals > New Year's Eve / solar terms > lunar day), black weekdays, red weekends and dimmed days from adjacent months. Statutory days off (休) and makeup workdays (班) come from the holiday-cn open dataset, fetched per year and cached as `holiday-cn-<year>.json` in the user data directory (published years never change, so cached files are used indefinitely). The "假期" dropdown lists the statutory holidays of the displayed year and jumps to the first day of the selected one. Years range from 5 years back to 1 year ahead of the current year; months 1-12; the `<`/`>` buttons step months and roll over across year boundaries, disabled at the range edges; "今天" jumps back to the current month. Each week row ends with its ISO week number.
- Click a date to open a detail panel: solar date / weekday / lunar summary plus a countdown to the nearest holiday such as "距离 2027年元旦 还有29天", or "正值 xx 假期第 N 天" when the date falls inside a holiday. Clicking the same date again closes the panel. Clicking a date from an adjacent month jumps to that month with the day still selected, so the full month is shown.
- Tool registry: every tool registers itself in `init()`; the catalog no longer keeps a hand-written mock list.

## Quick start

Requires Go (see `go.mod`) and Bun:

```bash
bun install
bun run dev
```

`bun run dev` starts the Vite dev server at `http://localhost:5173` and opens the MyGo desktop window.  
`bun run dev:web` only starts the frontend; outside a MyGo window you need to mock the MyGo runtime yourself.

Build the desktop app with:

```bash
bun run build
```

Output goes to `build/`.

## Common commands

| Command | Description |
| --- | --- |
| `bun run dev` | Start the full desktop app in development mode |
| `bun run dev:web` | Start only the Vite frontend server |
| `bun run generate` | Regenerate `src/mygo.ts` from Go service methods |
| `bun run typecheck` | TypeScript type check |
| `bun run build:web` | Type check and build the frontend into `dist/` |
| `bun run build` | Build the desktop application |
| `go test ./...` | Run Go tests |
| `go vet ./...` | Run Go static checks |
| `go build ./...` | Compile Go packages |

## Layout

```text
main.go              App entry: window, tray, quit flag
service.go           Toolbox IPC service: catalog, state, settings, RunTool
store.go             JSON persistence for favorites, usage and settings
catalog.go           Category metadata and catalog built from the registry
tray.go              Tray menu
tools.go             Blank imports that trigger tool registration
internal/tools/      Registry, placeholder tools and tool implementations
src/                 Frontend entry, components, views and state
src/mygo.ts          Generated by mygo generate; do not edit by hand
mygo.config.ts       MyGo build configuration
```

Each tool lives in its own directory, for example:

```text
internal/tools/base64/      implemented
internal/tools/urlencode/   implemented
internal/tools/timestamp/   implemented
internal/tools/jsonformat/  implemented
...
```

## Adding a tool

1. Create `internal/tools/<id>/tool.go`.
2. Implement `tools.Tool`: `Meta()` returns catalog metadata, `Run(ctx, req)` contains the logic.
3. Implement `tools.DefaultSettings()` only if the tool has settings.
4. Call `tools.Register(New())` from `init()`.
5. Add a blank import in the root `tools.go` so the package is initialized.
6. Set `Implemented: true` for a real tool. For unfinished tools use `tools.Placeholder(...)`, which sets `Implemented=false` and makes `Run` return "该工具待实现".
7. Add Go tests. Tool calls go through the generic `Toolbox.RunTool`, so usually no new IPC method is needed. Run `bun run generate` only when Go service method signatures change.

Note: `src/views/tool.ts` uses one shared layout for Base64 and UrlEncode and dispatches settings by tool ID; timestamp, JSON, IP lookup and the holiday calendar have their own views in `src/views/timestamp.ts`, `src/views/jsonformat.ts`, `src/views/iplookup.ts` and `src/views/holidaycalendar.ts` (lunar/solar-term/festival computation lives in `src/lunar.ts`). Tools that need their own UI should continue to dispatch views by tool ID.

## Data and settings

State is stored in `tools-state.json` under MyGo's user data directory:

```json
{
  "favorites": ["base64"],
  "usage": { "base64": 3 },
  "settings": { "base64": { "charset": "utf-8" } }
}
```

- Favorites and usage counts are managed on the Go side.
- Settings are stored in the shared `settings` object, keyed by tool ID.
- `Toolbox.RunTool` merges tool defaults with saved settings into `Request.Options`.

## Related documents

- [AGENTS.md](./AGENTS.md): project conventions and maintenance notes
- [中文 README](./README.md)
