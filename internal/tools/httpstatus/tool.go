// Package httpstatus registers the HTTP status catalog entry.
package httpstatus

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "http-status",
		Title:       "HTTP 状态码",
		Description: "快速查询常见 HTTP 状态码的含义与用途",
		Category:    "dev",
		Icon:        "⌁",
		Color:       "green",
	}))
}
