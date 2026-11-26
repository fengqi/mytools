// Package caseconvert registers the case conversion catalog entry.
package caseconvert

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "case-convert",
		Title:       "大小写转换",
		Description: "驼峰、下划线、大小写等命名格式互转",
		Category:    "text",
		Icon:        "Aa",
		Color:       "pink",
	}))
}
