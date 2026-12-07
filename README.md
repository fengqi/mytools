# 我的小工具

[English README](./README.en.md)

基于 [MyGo](https://github.com/egoist/mygo) 的桌面小工具集合：Go 负责工具逻辑与状态持久化，前端使用原生 TypeScript + DOM，不依赖 React / Vue。

## 功能

- Base64 编解码：文本与 Base64 互转，支持 UTF-8 / GB2312。
- UrlEncode编码/解码：URL 百分号编码与解码。
- 时间戳格式化：实时时间戳，时间戳与日期时间双向转换（单条/批量）。
- JSON 格式化：格式化、压缩、校验与转义处理。
- 文本排序：按每行首个字母或数字字符排序，支持倒序。
- IP 查询：IPv4/IPv6/域名归属地查询，支持自定义 DNS 与 IP 库更新。
- 节假日日历：带农历、节气和法定假期标注的月历。
- 密码生成器：按长度、字符集与最少个数规则生成随机密码。
- htpasswd 密码生成：生成与校验 Apache / Nginx Basic Auth 密码条目（支持 bcrypt、APR1-MD5 与 SHA-1）。
- 端口占用：查看当前系统监听的 TCP/UDP 端口及占用进程，支持手动与自动刷新。

具体功能进入各工具页自行摸索，都不复杂。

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
internal/tools/      注册表与各工具实现
src/                 前端入口、组件、视图、状态
src/mygo.ts          由 mygo generate 生成，不要手改
mygo.config.ts       MyGo 构建配置
```

每个工具一个目录，例如：

```text
internal/tools/base64/      Base64 编解码
internal/tools/urlencode/   UrlEncode 编解码
internal/tools/timestamp/   时间戳格式化
internal/tools/jsonformat/  JSON 格式化
...
```

## 新增一个工具

1. 新建 `internal/tools/<id>/tool.go`。
2. 实现 `tools.Tool` 接口：`Meta()` 返回工具元数据，`Run(ctx, req)` 执行逻辑。
3. 需要设置项时再实现 `tools.DefaultSettings()`。
4. 在 `init()` 中调用 `tools.Register(New())`。
5. 在根目录 `tools.go` 中加一行 blank import，触发注册。
6. 新建 `src/views/<id>.ts` 视图并在 `src/main.ts` 的 `toolViews` 表注册路由。
7. 补充 Go 测试。工具逻辑走通用 `Toolbox.RunTool`，通常不需要新增 IPC 方法；只有修改 Go 服务方法签名时才需要运行 `bun run generate`。

注意：每个工具都有独立视图文件（如 `src/views/base64.ts`、`src/views/passgen.ts`），并已在 `src/main.ts` 的 `toolViews` 表注册路由。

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
