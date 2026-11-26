// Package unicode registers the Unicode conversion catalog entry.
package unicode

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "unicode",
		Title:       "Unicode 转换",
		Description: "字符与 Unicode 转义序列互转",
		Category:    "encode",
		Icon:        "U+",
		Color:       "orange",
	}))
}
