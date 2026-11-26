// Package jsonformat registers the JSON formatting catalog entry.
package jsonformat

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "json-format",
		Title:       "JSON 格式化",
		Description: "一键美化、压缩和校验 JSON，支持缩进设置",
		Category:    "dev",
		Icon:        "{}",
		Color:       "violet",
	}))
}
