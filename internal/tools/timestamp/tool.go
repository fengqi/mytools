// Package timestamp registers the timestamp formatting catalog entry.
package timestamp

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "timestamp",
		Title:       "时间戳格式化",
		Description: "秒级、毫秒级时间戳与日期互转，支持自定义格式",
		Category:    "dev",
		Icon:        "⏱",
		Color:       "blue",
	}))
}
