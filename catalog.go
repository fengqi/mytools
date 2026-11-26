package main

import "sort"

// Category is a tool group shown in the left navigation.
type Category struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Icon string `json:"icon"`
}

// Tool is an entry in the tool catalog.
type Tool struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Category    string `json:"category"`
	Icon        string `json:"icon"`
	Color       string `json:"color"`
}

var catalogCategories = []Category{
	{ID: "dev", Name: "开发工具", Icon: "⌘"},
	{ID: "text", Name: "文本处理", Icon: "文"},
	{ID: "encode", Name: "编码转换", Icon: "⇄"},
	{ID: "daily", Name: "日常工具", Icon: "工"},
}

// catalogTools is placeholder data for the interaction shell. Real tools
// replace these entries without changing the UI or the state format.
var catalogTools = []Tool{
	{ID: "timestamp", Title: "时间戳格式化", Description: "秒级、毫秒级时间戳与日期互转，支持自定义格式", Category: "dev", Icon: "⏱", Color: "blue"},
	{ID: "json-format", Title: "JSON 格式化", Description: "一键美化、压缩和校验 JSON，支持缩进设置", Category: "dev", Icon: "{}", Color: "violet"},
	{ID: "regex", Title: "正则测试", Description: "实时匹配正则表达式，查看捕获组与替换结果", Category: "dev", Icon: ".*", Color: "cyan"},
	{ID: "http-status", Title: "HTTP 状态码", Description: "快速查询常见 HTTP 状态码的含义与用途", Category: "dev", Icon: "⌁", Color: "green"},

	{ID: "text-dedupe", Title: "文本去重", Description: "按行去除重复内容，保留原始顺序", Category: "text", Icon: "≡", Color: "blue"},
	{ID: "case-convert", Title: "大小写转换", Description: "驼峰、下划线、大小写等命名格式互转", Category: "text", Icon: "Aa", Color: "pink"},
	{ID: "word-count", Title: "字数统计", Description: "统计字符数、单词数、行数与段落数", Category: "text", Icon: "#", Color: "orange"},
	{ID: "split-text", Title: "文本分割", Description: "按分隔符或固定长度拆分文本并批量输出", Category: "text", Icon: "✂", Color: "violet"},

	{ID: "url-encode", Title: "URL 编解码", Description: "对 URL 或参数进行 encode / decode 转换", Category: "encode", Icon: "URL", Color: "cyan"},
	{ID: "base64", Title: "Base64 编解码", Description: "文本与 Base64 互相转换，支持常见变体", Category: "encode", Icon: "64", Color: "green"},
	{ID: "url-params", Title: "URL 参数解析", Description: "把查询字符串整理成表格，支持增删参数", Category: "encode", Icon: "?", Color: "blue"},
	{ID: "unicode", Title: "Unicode 转换", Description: "字符与 Unicode 转义序列互转", Category: "encode", Icon: "U+", Color: "orange"},

	{ID: "video-audio", Title: "视频添加音频", Description: "给视频合并音频，支持淡入淡出、时间与音量设置", Category: "daily", Icon: "♪", Color: "violet"},
	{ID: "image-resize", Title: "图片压缩", Description: "调整尺寸与质量，批量压缩图片", Category: "daily", Icon: "▣", Color: "cyan"},
	{ID: "qrcode", Title: "二维码生成", Description: "把链接或文本生成二维码图片", Category: "daily", Icon: "QR", Color: "pink"},
	{ID: "random", Title: "随机数生成", Description: "生成指定范围的随机数字或随机字符串", Category: "daily", Icon: "№", Color: "green"},
}

func listCategories() []Category {
	return append([]Category(nil), catalogCategories...)
}

func listTools() []Tool {
	return append([]Tool(nil), catalogTools...)
}

func knownTool(id string) bool {
	for _, tool := range catalogTools {
		if tool.ID == id {
			return true
		}
	}
	return false
}

// topCombined puts favorites first, then fills up with the most used tools.
// The result is deduplicated by ID and capped at limit entries.
func topCombined(state State, limit int) []Tool {
	if limit < 0 {
		limit = 0
	}
	byID := make(map[string]Tool, len(catalogTools))
	for _, tool := range catalogTools {
		byID[tool.ID] = tool
	}

	result := make([]Tool, 0, limit)
	seen := make(map[string]bool, limit)
	for _, id := range state.Favorites {
		tool, ok := byID[id]
		if !ok || seen[id] {
			continue
		}
		seen[id] = true
		result = append(result, tool)
		if len(result) >= limit {
			return result
		}
	}

	rest := make([]Tool, 0, len(catalogTools))
	for _, tool := range catalogTools {
		if !seen[tool.ID] && state.Usage[tool.ID] > 0 {
			rest = append(rest, tool)
		}
	}
	sort.Slice(rest, func(i, j int) bool {
		a, b := state.Usage[rest[i].ID], state.Usage[rest[j].ID]
		if a != b {
			return a > b
		}
		return rest[i].ID < rest[j].ID
	})
	for _, tool := range rest {
		result = append(result, tool)
		if len(result) >= limit {
			break
		}
	}
	return result
}
