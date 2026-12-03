# 我的小工具

[English README](./README.en.md)

基于 [MyGo](https://github.com/egoist/mygo) 的桌面小工具集合：Go 负责工具逻辑与状态持久化，前端使用原生 TypeScript + DOM，不依赖 React / Vue。

目前 **Base64 编解码**、**UrlEncode编码/解码**、**时间戳格式化**、**JSON 格式化**、**文本排序**、**IP 查询**和**节假日日历**是完整实现；其余 10 个工具已经作为独立 Go 包自动注册，点击时由工具自身返回「该工具待实现」。

## 功能

- 左侧导航：首页 + 4 个分类；宽度可拖拽，过窄时折叠为图标并用 `title` 显示名称。
- 右侧卡片：图标 + 标题 + 描述；首页分为「我的工具」和「常用工具」，自动去重。
- 收藏：通过 `+` 打开选择器；整行时通过卡片右上角 hover `×` 移除。
- 常用工具：按使用次数排序，取前 10；托盘菜单合并收藏与常用，同样取前 10。
- 托盘：关闭窗口隐藏到托盘，同时隐藏 macOS Dock 图标，从托盘菜单重新打开时恢复；菜单提供「打开我的小工具」「退出」和工具快捷项，点击工具快捷项直接进入该工具页。
- 设置：按工具 ID 持久化；Base64 和 UrlEncode 的设置弹窗修改后立即保存，无确认步骤。
- 时间戳：实时当前时间戳、单条与批量双向转换；单位与时区现场切换，不持久化。
- JSON 格式化：CodeMirror 6 编辑器（行号、语法高亮、内置折叠），就地格式化校验、压缩、逐层转义/去除转义、Unicode 与中文互转，缩进方式可配置。
- IP 查询：单个 IPv4/IPv6/域名查询（网址自动裁剪成域名），结果按国家/省/市/行政区码/所有者/运营商/纬度/经度分行展示，域名解析出多个地址时分组显示；域名解析留空用系统 DNS，自定义 DNS 单个输入框按格式自动识别（host[:端口] → 53，host:853 → DoT，https://… → DoH），点「测试」可用后才保存；IP 库（ipip city.ipdb）存用户数据目录，设置里显示库版本 sha 与上次成功更新时间，「更新 IP 库」先比对远端 sha256sum，一致跳过、不一致才下载校验后替换。
- 节假日日历：月历视图，含农历、二十四节气与节日副标签（节日 > 除夕/节气 > 农历日），工作日黑色、周末红色、跨月置灰；法定放假（休）与调休上班（班）角标来自 holiday-cn 开源数据（按年拉取并文件缓存到用户数据目录 `holiday-cn-<年份>.json`，发布后的年份基本不再变化，命中文件缓存即离线可用）；「假期」下拉列出当前年份的法定假期，选择后跳到假期第一天；年份可选当前年往前 5 年到往后 1 年，月份 1-12，`<`/`>` 逐月翻页并在 12 月↔次年 1 月间跨年，边界处禁用；「今天」一键回到当月；每周行末显示该周的 ISO 周数。
- 日期详情：点击日期打开面板，显示公历/星期/农历摘要与最近假期倒计时「距离 2027年元旦 还有N天」（落在假期内显示「正值 xx 假期第 N 天」）；再次点击同一日期关闭面板。点击跨月日期时自动跳转到所在月份并保持该日选中，以完整展示那个月。
- 工具注册：每个工具在自己的 Go 包中 `init()` 注册，目录不维护手工 mock 列表。

## 快速开始

需要 Go（版本见 `go.mod`）和 Bun：

```bash
bun install
bun run dev
```

`bun run dev` 会启动 Vite 开发服务器（`http://localhost:5173`）并打开 MyGo 桌面窗口。  
`bun run dev:web` 只启动前端页面；脱离 MyGo 窗口时需要自行 mock MyGo runtime。

构建桌面应用：

```bash
bun run build
```

产物输出到 `build/`。构建并安装到 `/Applications`：

```bash
bun run install
```

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | 开发模式启动完整桌面应用 |
| `bun run dev:web` | 仅启动前端 Vite 服务器 |
| `bun run generate` | 根据 Go 服务方法重新生成 `src/mygo.ts` |
| `bun run typecheck` | TypeScript 类型检查 |
| `bun run build:web` | 类型检查并构建前端到 `dist/` |
| `bun run build` | 构建桌面应用 |
| `bun run install` | 构建桌面应用并安装到 `/Applications`（替换旧版本） |
| `go test ./...` | 运行 Go 测试 |
| `go vet ./...` | Go 静态检查 |
| `go build ./...` | 编译 Go 包 |

## 目录结构

```text
main.go              应用入口：窗口、托盘、退出标志
service.go           Toolbox IPC 服务：目录、状态、设置、通用 RunTool
store.go             收藏 / 使用次数 / 设置的 JSON 持久化
catalog.go           分类元数据与工具目录（来自注册表）
tray.go              托盘菜单
tools.go             blank import，触发各工具包的 init()
internal/tools/      注册表、占位工具、各工具实现
src/                 前端入口、组件、视图、状态
src/mygo.ts          由 mygo generate 生成，不要手改
mygo.config.ts       MyGo 构建配置
```

每个工具一个目录，例如：

```text
internal/tools/base64/      已实现
internal/tools/urlencode/   已实现
internal/tools/timestamp/   已实现
internal/tools/jsonformat/  已实现
...
```

## 新增一个工具

1. 新建 `internal/tools/<id>/tool.go`。
2. 实现 `tools.Tool` 接口：`Meta()` 返回工具元数据，`Run(ctx, req)` 执行逻辑。
3. 需要设置项时再实现 `tools.DefaultSettings()`。
4. 在 `init()` 中调用 `tools.Register(New())`。
5. 在根目录 `tools.go` 中加一行 blank import，触发注册。
6. 新增真实工具时 `Meta.Implemented` 设为 `true`；未实现时用 `tools.Placeholder(...)`，它会自动设为 `false`，`Run` 返回「该工具待实现」。
7. 补充 Go 测试。工具逻辑走通用 `Toolbox.RunTool`，通常不需要新增 IPC 方法；只有修改 Go 服务方法签名时才需要运行 `bun run generate`。

注意：`src/views/tool.ts` 用同一套布局渲染 Base64 和 UrlEncode 并按工具 ID 分发设置项；时间戳、JSON、IP 查询与节假日日历分别有独立视图 `src/views/timestamp.ts`、`src/views/jsonformat.ts`、`src/views/iplookup.ts`、`src/views/holidaycalendar.ts`（农历/节气/节日计算在 `src/lunar.ts`）。新增需要独立界面的工具时，继续按工具 ID 分发视图。

## 数据与设置

状态保存在 MyGo 用户数据目录下的 `tools-state.json`：

```json
{
  "favorites": ["base64"],
  "usage": { "base64": 3 },
  "settings": { "base64": { "charset": "utf-8" } }
}
```

- 收藏和使用次数统一由 Go 侧管理。
- 设置按工具 ID 存到同一个 JSON 的 `settings` 字段。
- `Toolbox.RunTool` 会把工具默认设置与已保存设置合并后传入 `Request.Options`。

## 相关文档

- [AGENTS.md](./AGENTS.md)：项目约定与维护注意事项
- [English README](./README.en.md)
