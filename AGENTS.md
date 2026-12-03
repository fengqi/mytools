# AGENTS.md

本文件记录本项目的维护约定，供后续开发或 AI 代理修改代码前阅读。用户可见的说明见 [README.md](./README.md)。

## 先读什么

1. `README.md`：产品功能、命令、目录结构。
2. `internal/tools/tools.go`：工具接口、注册表、请求/响应结构。
3. `service.go`：`Toolbox` IPC 边界。
4. `src/store.ts`：前端状态与路由。
5. 涉及 MyGo API 版本升级或原生 UI 行为时，额外阅读 `.agents/skills/mygo-maintenance/SKILL.md`，并对照当前 pin 的 MyGo 源码确认 API。

## 技术栈

- Go 后端 + 系统 WebView（[MyGo](https://github.com/egoist/mygo) v0.10.0），不是 Tauri。
- 前端：原生 TypeScript + DOM；**不要引入 React / Vue / Svelte 等框架**。CodeMirror 6 是唯一允许的编辑器组件依赖（目前仅 JSON 工具使用）。
- 包管理：Bun；前端依赖 `mygo-runtime` / `mygo-cli` 必须与 Go 侧 MyGo 版本一致。
- Go 版本以 `go.mod` 为准。

## 不可破坏的约定

### 工具与目录

- 每个工具一个独立包：`internal/tools/<id>/tool.go`。包名用小写无连字符，工具 ID 可用连字符，例如 `url-encode` / package `urlencode`。
- 工具在 `init()` 中调用 `tools.Register(...)`；根目录 `tools.go` 用 blank import 触发注册。Go 不能在运行时发现包，因此新增工具仍需在这里加 import。
- **不要恢复 `catalogTools` 手工列表**。`catalog.go` 的目录数据来自 `tools.List()`，只保留分类元数据。
- 未实现工具用 `tools.Placeholder(...)`：它强制 `Implemented=false`，`Run` 返回「该工具待实现」。占位工具点击后不应打开工具页。
- 实现真实工具时替换 `Placeholder`，在 `Meta()` 中设置 `Implemented: true`。前端靠这个字段决定是否进入工具页。

### IPC 与设置

- 工具调用统一走 `Toolbox.RunTool(id, Request)`。除非确有必要，不要为每个工具新增 IPC 方法。
- `src/mygo.ts` 是生成文件，**不要手改**。修改 Go 服务方法或其参数/返回类型后运行 `bun run generate`。
- 设置通过 `SettingsProvider.DefaultSettings()` 声明默认值；`service.go` 负责合并默认值与用户保存值并写入 `Request.Options`。
- 状态文件是用户数据目录下的 `tools-state.json`，结构包含 `favorites`、`usage`、`settings`。写盘使用直接 `os.WriteFile`；不要改回 tmp + `os.Rename`，在该用户数据目录会报 `operation not permitted`。

### 交互行为

- 收藏卡片满行时通过 hover `×` 移除；不要改成右键菜单。
- 「我的工具」按收藏顺序展示，未满一行补 `+`；「常用工具」排除已收藏项、按使用次数降序、取前 10。
- 托盘菜单顺序：打开、退出、分隔线，然后是收藏与使用次数合并去重后的前 10。
- 关闭窗口隐藏到托盘，并调用 `mygo.App.Dock.Hide()` 隐藏 macOS Dock 图标；从托盘重新打开时先 `Dock.Show()` 恢复 Dock 图标再 `win.Show()`（`trayApp.show()`）。退出时必须通过 `OnBeforeQuit` 标志跳过 `OnClose` 的隐藏逻辑。
- 托盘菜单的工具快捷项不直接操作状态：点击后 `trayApp.show()` 打开窗口并 `OpenTool.Emit`（`events.go` 声明，前端 `src/main.ts` 订阅后走 `useTool`），使用计数与页面跳转统一由前端处理，避免 Go/前端双重计数。
- 左侧导航宽度范围 56~360px，低于 116px 切为 icon-only，并用 `title` 提供 hover 名称。
- Base64 解码需要兼容缺失尾部 `=`：`std` / `url` 变体按长度补 `=`，`rawstd` / `rawurl` 不补；计算长度时要先去掉首尾空白和 CRLF。
- UrlEncode 编码对非 unreserved 字节输出 `%XX`，空格默认转 `+`（设置可切 `%20`）；解码默认把 `+` 当空格（设置可关闭），GB2312 通过 GBK 编解码。
- 工具页的编码按钮固定为 `.tool-action.primary` 蓝色，解码按钮固定为普通 `.tool-action` 白色；不要恢复点击后切换 `.active` 的蓝白行为。
- 时间戳工具没有设置项：单位、时区、暂停/继续只作为 `src/views/timestamp.ts` 的局部状态，不写 `Toolbox.setSettings`；离开工具页时 `cleanupTimestampTool()` 负责停掉实时时钟。
- 文本排序按每行首个 `[0-9A-Za-z]` 字符排序（`- dad` 以 `d` 参与），同键行保持原顺序（稳定排序）；逆向排序是正向结果的完全倒序；无字母数字行（空行、纯符号行）的位置由设置控制，默认末尾；忽略大小写默认开启。
- JSON 工具基于 CodeMirror 6（`src/views/jsonformat.ts`）：行号、折叠（foldGutter）与高亮都由编辑器提供；搜索面板（`@codemirror/search` 的 `searchKeymap` + `highlightSelectionMatches`，Cmd/Ctrl-F 唤起）也在编辑器扩展内配置，面板样式走 `jsonEditorTheme` 内的 `.cm-panel.cm-search` 规则；`webkitGhostSelectionGuard` 系列逻辑用于规避 WKWebView 幽灵选区（滚动/整文档替换后 WebKit 内部拖选会话锚点被污染，未聚焦时点击会从旧锚点延伸出选区并滚回旧位置）：未聚焦的 mousedown 由 guard 接管（preventDefault、按坐标放光标、恢复滚动栈），selectionchange/mouseup 里保留兜底收敛与 DOM 选区一致性清理，不要删除；已知取舍是未聚焦状态下首次双击选词/拖动选区不生效，需先单击聚焦。所有操作直接改写同一编辑器内容；转义/去除转义每次只加/减一层；缩进设置只有空格/Tab 与 2/4/8 三档；高亮颜色走 `--json-number` / `--json-literal` 等 CSS 变量以适配暗色主题。离开工具页时 `cleanupJsonTool()` 负责销毁 EditorView。
- IP 查询（`internal/tools/iplookup`）用 ipdb-go 读取用户数据目录下的 `city.ipdb`（库地址 `https://apt.ourbluecity.com/ipdb/city.ipdb`）。视图是独立的 `src/views/iplookup.ts`（不用 `tool.ts` 的共用布局）：**单值查询**（单个 input + 回车触发，不支持多行），无交换按钮；点击查询时前端先把含 `scheme://` 的输入裁剪成 host 并原地替换；`lookup` action 返回 JSON `{input, results:[{ip, country, region, city, adminCode, owner, isp, latitude, longitude}]}`（adminCode 即 ipdb 的 china_admin_code，海外条目无此字段自动省略；域名解析出多个地址时每地址一组），前端按组渲染字段列表（`ip-result-*` 类，label/value 分行，空字段跳过）。设置面板复用 `#settings-overlay` + `settings-*` 类；新增样式只有 `.ip-input-row`、`.ip-input`、`.ip-result*`、`.ip-dns-input`、`.settings-status`、`.settings-value`（与 settings-name 同基线的等宽文本，用于 sha 显示）。「更新 IP 库」在设置弹窗里，显示两行：`IP 库版本`（`dbInfo` action 返回 JSON `{sha256, updatedAt}`，control 只显示 sha 前 16 位，「前 16 位」写在 description 里）与更新按钮（文案只有「更新」）+ 上次成功更新时间（与按钮同行，`city.ipdb.meta` 只在成功替换后写入，本地时间 `2006-01-02 15:04:05`）。更新流程：先下载 `city.ipdb.sha256sum.txt` 与本地文件 sha256 比对，一致直接返回；不一致才下载（内存中校验通过后 `os.WriteFile` 落盘，遵守该目录不用 tmp+rename 的约定）。DNS 是单个设置项 `dnsServer`：留空走系统 DNS，Go 侧 `dnsEndpoint` 自动识别格式（`https://` 开头 → DoH，端口 853 → DoT（`tcp-tls` + SNI），其余 → 普通 53）；udp/dot 走 miekg/dns，DoH 是 RFC 8484 的 POST（`dns.Msg` Pack/Unpack，miekg/dns 本身不带 DoH）。设置里 DNS 输入不即时保存：`testDns` action（用 `www.baidu.com` 试解析）返回成功后前端才 `setSettings`。注意当前该 city.ipdb 的 `Languages()` 只有 `["CN"]`，设置里选 en 会报查询失败。

## 修改位置速查

| 需求 | 修改位置 |
| --- | --- |
| 新增工具 | `internal/tools/<id>/`、`tools.go` |
| 工具元数据 | 对应工具的 `Meta()` |
| 工具设置 | 对应工具的 `DefaultSettings()` 与 `settings.go` |
| IPC 方法 / 生成类型 | `service.go` → `bun run generate` |
| 收藏 / 计数 / 设置持久化 | `store.go` |
| 分类与目录排序 | `catalog.go` |
| 托盘菜单 | `tray.go` |
| 首页 / 分类卡片 | `src/views/home.ts`、`src/views/category.ts` |
| 工具页 | `src/views/tool.ts`（Base64 / UrlEncode / 文本排序共用布局，按钮列表在 `actions` 中配置）；时间戳在 `src/views/timestamp.ts`，JSON 在 `src/views/jsonformat.ts`，IP 查询在 `src/views/iplookup.ts` |
| 通用样式 | `src/style.css` |

## 验证清单

修改后按需执行；涉及 Go 或公共 IPC 时尽量全部执行：

```bash
gofmt -l .
go test ./...
go vet ./...
go build ./...
bun run generate
bun run typecheck
bun run build:web
```

- 改动工具逻辑：至少补充对应 `_test.go` 并运行 `go test ./...`。
- 改动服务方法签名：必须运行 `bun run generate`，确认 `src/mygo.ts` 更新。
- 改动布局、拖拽、弹窗或卡片交互：用浏览器实际点击验证，不要只靠类型检查。
- 改动 MyGo 版本：先读 `.agents/skills/mygo-maintenance/SKILL.md`，对照新版本源码确认 API，再跑完整验证。
