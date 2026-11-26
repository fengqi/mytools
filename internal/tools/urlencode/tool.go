// Package urlencode registers the URL encoding catalog entry.
package urlencode

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "url-encode",
		Title:       "URL 编解码",
		Description: "对 URL 或参数进行 encode / decode 转换",
		Category:    "encode",
		Icon:        "URL",
		Color:       "cyan",
	}))
}
