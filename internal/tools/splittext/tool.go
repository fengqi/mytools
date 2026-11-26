// Package splittext registers the text splitting catalog entry.
package splittext

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "split-text",
		Title:       "文本分割",
		Description: "按分隔符或固定长度拆分文本并批量输出",
		Category:    "text",
		Icon:        "✂",
		Color:       "violet",
	}))
}
