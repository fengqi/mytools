// Package urlparams registers the URL parameters catalog entry.
package urlparams

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "url-params",
		Title:       "URL 参数解析",
		Description: "把查询字符串整理成表格，支持增删参数",
		Category:    "encode",
		Icon:        "?",
		Color:       "blue",
	}))
}
