// Package randomtool registers the random generator catalog entry.
package randomtool

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "random",
		Title:       "随机数生成",
		Description: "生成指定范围的随机数字或随机字符串",
		Category:    "daily",
		Icon:        "№",
		Color:       "green",
	}))
}
