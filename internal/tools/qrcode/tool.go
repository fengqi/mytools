// Package qrcode registers the QR code catalog entry.
package qrcode

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "qrcode",
		Title:       "二维码生成",
		Description: "把链接或文本生成二维码图片",
		Category:    "daily",
		Icon:        "QR",
		Color:       "pink",
	}))
}
