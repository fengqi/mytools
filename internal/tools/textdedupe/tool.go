// Package textdedupe registers the text deduplication catalog entry.
package textdedupe

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "text-dedupe",
		Title:       "文本去重",
		Description: "按行去除重复内容，保留原始顺序",
		Category:    "text",
		Icon:        "≡",
		Color:       "blue",
	}))
}
