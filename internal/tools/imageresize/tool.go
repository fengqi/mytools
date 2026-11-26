// Package imageresize registers the image compression catalog entry.
package imageresize

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "image-resize",
		Title:       "图片压缩",
		Description: "调整尺寸与质量，批量压缩图片",
		Category:    "daily",
		Icon:        "▣",
		Color:       "cyan",
	}))
}
