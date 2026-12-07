# AGENTS.md

本文件记录本项目的维护约定，供后续开发或 AI 代理修改代码前阅读。用户可见的说明见 [README.md](./README.md)。

## 先读什么

1. `README.md`：产品功能、命令、目录结构。
2. `internal/tools/tools.go`：工具接口、注册表、请求/响应结构。
3. `service.go`：`Toolbox` IPC 边界。
4. `src/store.ts`：前端状态；工具视图的路由分发在 `src/main.ts` 的 `toolViews` 表。
5. 涉及 MyGo API 版本升级或原生 UI 行为时，额外阅读 `.agents/skills/mygo-maintenance/SKILL.md`，并对照当前 pin 的 MyGo 源码确认 API。

## 技术栈

- Go 后端 + 系统 WebView（[MyGo](https://github.com/egoist/mygo) v0.10.0），不是 Tauri。
- 前端：原生 TypeScript + DOM；**不要引入 React / Vue / Svelte 等框架**。CodeMirror 6 是唯一允许的编辑器组件依赖（目前仅 JSON 工具使用）。
- 包管理：Bun；前端依赖 `mygo-runtime` / `mygo-cli` 必须与 Go 侧 MyGo 版本一致。
- Go 版本以 `go.mod` 为准。

## 不可破坏的约定

### 工具与目录

- 每个工具一个独立包：`internal/tools/<id>/tool.go`。包名用小写无连字符，工具 ID 可用连字符，例如 `url-encode` / package `urlencode`。
- **每个工具一个独立视图文件 `src/views/<id>.ts`（按需配 `<id>.css`），没有共享的工具布局文件**；新增工具在 `src/main.ts` 的 `toolViews` 表里注册自己的渲染函数。
- 工具在 `init()` 中调用 `tools.Register(...)`；根目录 `tools.go` 用 blank import 触发注册。Go 不能在运行时发现包，因此新增工具仍需在这里加 import。
- **不要恢复 `catalogTools` 手工列表**。`catalog.go` 的目录数据来自 `tools.List()`，只保留分类元数据。

### IPC 与设置

- 工具调用统一走 `Toolbox.RunTool(id, Request)`。除非确有必要，不要为每个工具新增 IPC 方法。
- `src/mygo.ts` 是生成文件，**不要手改**。修改 Go 服务方法或其参数/返回类型后运行 `bun run generate`。
- 设置通过 `SettingsProvider.DefaultSettings()` 声明默认值；`service.go` 负责合并默认值与用户保存值并写入 `Request.Options`。
- 状态文件是用户数据目录下的 `tools-state.json`，结构包含 `favorites`、`usage`、`settings`。写盘使用直接 `os.WriteFile`；不要改回 tmp + `os.Rename`，在该用户数据目录会报 `operation not permitted`。

### 交互行为

- 收藏卡片满行时通过 hover `×` 移除；不要改成右键菜单。
- 「我的工具」按收藏顺序展示，未满一行补 `+`；「全部工具」罗列所有工具（含已收藏项，会与「我的工具」重复展示），按使用次数降序、同次数按 id 排序，不限制条数。
- 托盘菜单顺序：打开、退出、分隔线，然后是收藏与使用次数合并去重后的前 10。
- 关闭窗口隐藏到托盘，并调用 `mygo.App.Dock.Hide()` 隐藏 macOS Dock 图标；从托盘重新打开时先 `Dock.Show()` 恢复 Dock 图标再 `win.Show()`（`trayApp.show()`）。退出时必须通过 `OnBeforeQuit` 标志跳过 `OnClose` 的隐藏逻辑。
- 托盘菜单的工具快捷项不直接操作状态：点击后 `trayApp.show()` 打开窗口并 `OpenTool.Emit`（`events.go` 声明，前端 `src/main.ts` 订阅后走 `useTool`），使用计数与页面跳转统一由前端处理，避免 Go/前端双重计数。
- 左侧导航宽度范围 56~360px，低于 116px 切为 icon-only，并用 `title` 提供 hover 名称。
- Base64 解码需要兼容缺失尾部 `=`：`std` / `url` 变体按长度补 `=`，`rawstd` / `rawurl` 不补；计算长度时要先去掉首尾空白和 CRLF。
- UrlEncode 编码对非 unreserved 字节输出 `%XX`，空格默认转 `+`（设置可切 `%20`）；解码默认把 `+` 当空格（设置可关闭），GB2312 通过 GBK 编解码。
- 工具页的编码按钮固定为 `.tool-action.primary` 蓝色，解码按钮固定为普通 `.tool-action` 白色；不要恢复点击后切换 `.active` 的蓝白行为。
- 时间戳工具没有设置项：单位、时区、暂停/继续只作为 `src/views/timestamp.ts` 的局部状态，不写 `Toolbox.setSettings`；离开工具页时 `cleanupTimestampTool()` 负责停掉实时时钟并销毁日期时间选择面板。
- 日期时间转时间戳不用原生 `datetime-local`：输入框右侧内嵌日历按钮（`.ts-input-icon`）弹出 `src/components/datetimepicker.ts` 的自定义面板（样式 `datetimepicker.css`，前缀 `dtp-*`，挂 body、fixed 定位、空间不足自动上翻）。面板交互：左侧月历（周一起始 42 格，`«‹›»` 翻年月）；点年/月标题缩为年份宫格（每页 20 年、1900–2100 翻页）/月份宫格（1–12），选完回月历；右侧时/分/秒滚动列（scroll-snap，选中项居中高亮，点击项平滑滚动）；底部「确定」（回填输入框并触发转换）与「此刻」；点击面板外或 Esc 关闭。输入框仍可手输，面板打开时从输入框解析初始值（`YYYY-MM-DD H:mm[:ss]`），失败用当前时间。
- 文本排序按每行首个 `[0-9A-Za-z]` 字符排序（`- dad` 以 `d` 参与），同键行保持原顺序（稳定排序）；逆向排序是正向结果的完全倒序；无字母数字行（空行、纯符号行）的位置由设置控制，默认末尾；忽略大小写默认开启。
- 密码生成器（`internal/tools/passgen`）：`generate` action 用 crypto/rand 生成密码；长度 6~128 默认 12，设置项 length / upper / lower / digit / symbol / minDigits / minSymbols / avoidAmbiguous（默认全开、各 2、避免易混淆开启）。易混淆字符集为 `Il1O0o`；对应字符池关闭时其最少个数强制为 0；minDigits+minSymbols > length 返回错误。前端 `src/views/passgen.ts`：顶部密码卡片（符号红 `--danger`、数字蓝 `--accent`）+ 重新生成/复制图标按钮；配置分两个卡片——长度一张、包含（A-Z/a-z/0-9/!@#$%^&* 复选框 + 数字/特殊字符最少个数 + 避免易混淆）一张；任何设置变动立即重新生成并 `setSettings` 持久化；number 输入隐藏浏览器 spinner（`.pg-input` 的 `appearance:none`），blur 时钳制到有效范围；密码下方「最近生成」保留 10 条，为流式色块芯片（flex-wrap 一行多个，5 种 tint 色 `pg-tint-*` 循环，`--pg-tint` 变量 + `color-mix` 上色，点击芯片复制）。生成调用串行化（`generating` promise 链）防止快速连续变更交错。样式前缀 `pg-*`，在 `src/views/passgen.css`。
- JSON 工具基于 CodeMirror 6（`src/views/jsonformat.ts`）：行号、折叠（foldGutter）与高亮都由编辑器提供；搜索面板（`@codemirror/search` 的 `searchKeymap` + `highlightSelectionMatches`，Cmd/Ctrl-F 唤起）也在编辑器扩展内配置，面板样式走 `jsonEditorTheme` 内的 `.cm-panel.cm-search` 规则；`webkitGhostSelectionGuard` 系列逻辑用于规避 WKWebView 幽灵选区（滚动/整文档替换后 WebKit 内部拖选会话锚点被污染，未聚焦时点击会从旧锚点延伸出选区并滚回旧位置）：未聚焦的 mousedown 由 guard 接管（preventDefault、按坐标放光标、恢复滚动栈），selectionchange/mouseup 里保留兜底收敛与 DOM 选区一致性清理，不要删除；已知取舍是未聚焦状态下首次双击选词/拖动选区不生效，需先单击聚焦。所有操作直接改写同一编辑器内容；转义/去除转义每次只加/减一层；缩进设置只有空格/Tab 与 2/4/8 三档；高亮颜色走 `--json-number` / `--json-literal` 等 CSS 变量以适配暗色主题。离开工具页时 `cleanupJsonTool()` 负责销毁 EditorView。
- IP 查询（`internal/tools/iplookup`）用 ipdb-go 读取用户数据目录下的 `city.ipdb`（库地址 `https://apt.ourbluecity.com/ipdb/city.ipdb`）。视图是独立的 `src/views/iplookup.ts`：**单值查询**（单个 input + 回车触发，不支持多行），无交换按钮；点击查询时前端先把含 `scheme://` 的输入裁剪成 host 并原地替换；`lookup` action 返回 JSON `{input, results:[{ip, country, region, city, adminCode, owner, isp, latitude, longitude}]}`（adminCode 即 ipdb 的 china_admin_code，海外条目无此字段自动省略；域名解析出多个地址时每地址一组），前端按组渲染字段列表（`ip-result-*` 类，label/value 分行，空字段跳过）。设置面板复用 `#settings-overlay` + `settings-*` 类；新增样式只有 `.ip-input-row`、`.ip-input`、`.ip-result*`、`.ip-dns-input`、`.settings-status`、`.settings-value`（与 settings-name 同基线的等宽文本，用于 sha 显示）。「更新 IP 库」在设置弹窗里，显示两行：`IP 库版本`（`dbInfo` action 返回 JSON `{sha256, updatedAt}`，control 只显示 sha 前 16 位，「前 16 位」写在 description 里）与更新按钮（文案只有「更新」）+ 上次成功更新时间（与按钮同行，`city.ipdb.meta` 只在成功替换后写入，本地时间 `2006-01-02 15:04:05`）。更新流程：先下载 `city.ipdb.sha256sum.txt` 与本地文件 sha256 比对，一致直接返回；不一致才下载（内存中校验通过后 `os.WriteFile` 落盘，遵守该目录不用 tmp+rename 的约定）。DNS 是单个设置项 `dnsServer`：留空走系统 DNS，Go 侧 `dnsEndpoint` 自动识别格式（`https://` 开头 → DoH，端口 853 → DoT（`tcp-tls` + SNI），其余 → 普通 53）；udp/dot 走 miekg/dns，DoH 是 RFC 8484 的 POST（`dns.Msg` Pack/Unpack，miekg/dns 本身不带 DoH）。设置里 DNS 输入不即时保存：`testDns` action（用 `www.baidu.com` 试解析）返回成功后前端才 `setSettings`。注意当前该 city.ipdb 的 `Languages()` 只有 `["CN"]`，设置里选 en 会报查询失败。
- 节假日日历（`internal/tools/holidaycalendar`）只提供 `holidays` action：按年从 `https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/{年份}.json` 拉取法定假日（`{year, days:[{name, date, isOffDay}]}`），缓存顺序为内存 → 用户数据目录文件 `holiday-cn-<年份>.json`（发布后的年份数据不变，文件缓存无限期使用；读取时仍做年份匹配与 ISO 日期校验，损坏则忽略重新拉取）→ 网络；拉取失败或 404（未来年份未发布）返回错误，前端静默降级为无休/班角标，不重试同一年。视图是独立的 `src/views/holidaycalendar.ts`：农历/节气/节日计算内置于该文件（农历用 1900-2100 压缩数据表，与官方 calendar.js 同源——网上流传的部分实现 2026/2027 条目有误；节气用寿星公式 21 世纪 C 值 + `TERM_EXCEPTIONS` 例外修正；副标签优先级：公历节日 > 母亲节/父亲节 > 农历节日/除夕 > 节气 > 农历日）。月网格固定 42 格（周一开头），跨月日期置灰、周末红、休（红底粉框）/班（灰）/今（蓝描边）角标，每行末列显示该行周一的 ISO 周数；`<`/`>` 逐月翻页并在年界滚动，年份范围当前年-5 ~ +1，边界处按钮 `disabled`。日期格用 `aspect-ratio: 1/1` 保持正方形，实际边长由 `fitCells()` 按容器宽高计算写入 `--cal-cell`（ResizeObserver 观察视图与容器，先按宽高估算再按实测剩余空间迭代收敛 ≤3 轮，clamp 44~130px，字号/内边距随该变量缩放；fit 时读 `.section` 的 margin-bottom（全局已改为 `.section + .section` 兄弟间距，单 section 工具页为 0；fitCells 仍保留内联清零兜底）；挂载后 600ms 内 rAF 逐帧重算（侧栏布局未稳定时 availW 会测错，迭代时按当前 availW 钳制横向溢出），保证工具栏/网格/详情一屏完整可见、底部无大块留白。网格和详情包在 `.cal-body` 里：详情面板宽度由 `applyCellSize` 设为网格实际渲染宽度（右缘与日历对齐，不超出日期区域；曾试过通栏/右侧 300px 卡片/整体居中，用户都不要，已删对应代码）；hover 显示浅色底（休/班格因已有底色改用描边提示，`.cal-cell.off:hover:not(.selected):not(.today)`）。工具栏布局：全部左对齐（返回/简介/工具栏/日历同一左缘，曾试过整体居中被用户否决），工具栏宽度由 `applyCellSize` 设为网格实际渲染宽度（spacer 把「今天」推到日历右缘），`< 月份 >` 在 `.cal-month-group` 内贴成一组（gap 2px），月份标签 `.cal-select-month .cal-select-label` 定宽 min-width 30px（避免 1 位/2 位月份切换按钮宽度跳变）；下拉箭头是内联 SVG chevron（文字 ▾ 小字号下渲染成一个点），`.cal-select.open` 时旋转 180° 变 ^；下拉菜单用 `.cal-option.selected` 高亮当前项（蓝色加粗 + `::after` ✓，年份=当前年、月份=当前月、假期=最近点选的假期名，展开时 scrollIntoView 到选中项）。假期下拉按 `name` 分组取每个假期的第一个 `isOffDay` 日期，选中后跳转并保持蓝色描边（selected）。选中态常驻：进入视图默认选中当天且详情面板展开；点击日期总是选中（重复点击不取消）；蓝框只跟 `.selected`（today 只有蓝字 + 今角标，无框）；点击跨月日期跳转到所在月份并保持该日选中（`renderAll()`）；「今天」按钮回当天并选中；`<`/`>` 翻月与年/月下拉都保留 selected（详情常驻，网格尺寸翻月不跳变；仅跨年时清 `pickedHoliday` 假期高亮）。点击日期格打开 `cal-detail` 详情面板（背景 `--accent-soft` 与日历区区分，label 底色用 `--card`）：公历/星期/农历摘要、最近假期倒计时（跨 `holidayGroups(year)+holidayGroups(year+1)` 计算，日期在假期区间内显示「正值…第 N 天」，否则取下一个假期首日「距离…还有N天」；当年/次年数据未就绪显示加载中文案）。离开工具页由 `cleanupHolidayCalendarTool()` 移除 document 级 pointerdown 监听并中止未完成回调的重绘。样式类前缀 `cal-*`，全部在 `src/views/holidaycalendar.css`（含 `--cal-*` 主题变量，明暗两套），不在 style.css。
- 端口占用（`internal/tools/portlookup`）只提供 `list` action：执行 `lsof -nP -i -F pcPTn`（-F 逐字段输出，命令名含空格不影响解析），Go 侧过滤出 TCP `TST=LISTEN` 套接字与已绑定端口的无对端 UDP 套接字（名字含 `->` 的已连接 UDP 与 `*:*` 未绑定项丢弃），`splitName` 兼容 IPv6 `[::1]:port` 与 zone id，按协议（TCP 前）→ 端口 → 地址 → 进程名排序并按 `协议|地址|端口|进程|pid` 去重，返回 JSON `{entries:[{protocol, address, port, process, pid}]}`。视图是独立的 `src/views/portlookup.ts`：顶部搜索输入框居左（实时过滤当前数据，右侧内嵌 × 清除并复位列表，无匹配显示「无匹配端口」），「刷新」按钮与自动刷新下拉居右（下拉与按钮等高，无「自动刷新」文字标签；局部状态，默认 off，档位 关闭/1s/5s/10s/30s/1m/5m，不写 setSettings），进入页面自动查询一次，定时器存模块级 `activeTimer`，离开工具页由 `cleanupPortLookupTool()` 清理；端口/进程/PID 三列表头可点击排序（升/降序循环，`↑`/`↓` 符号容器定宽占位，列宽不跳变，排序在搜索过滤之后应用）。请求用序号守卫丢弃晚到的旧响应。样式前缀 `pl-*`，在 `src/views/portlookup.css`。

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
| 工具页 | 每个工具一个独立视图文件，如：`src/views/base64.ts`；新增工具时在 `src/main.ts` 的 `toolViews` 表注册 |
| 样式 | 工具私有的样式放在 `src/views/<工具名>.css`，由对应视图 TS 顶部 `import "./xxx.css"` 引入（Vite 自动打包，参考 `holidaycalendar.ts` / `holidaycalendar.css`）；跨工具公用样式仍在 `src/style.css`，不要把单个工具的样式写进 style.css |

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
