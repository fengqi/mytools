// Package wordcount registers the word count catalog entry.
package wordcount

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "word-count",
		Title:       "字数统计",
		Description: "统计字符数、单词数、行数与段落数",
		Category:    "text",
		Icon:        "#",
		Color:       "orange",
	}))
}
