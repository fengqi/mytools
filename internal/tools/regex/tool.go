// Package regex registers the regex testing catalog entry.
package regex

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "regex",
		Title:       "正则测试",
		Description: "实时匹配正则表达式，查看捕获组与替换结果",
		Category:    "dev",
		Icon:        ".*",
		Color:       "cyan",
	}))
}
