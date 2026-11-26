// Package urlencode implements URL percent encoding and decoding.
package urlencode

import (
	"context"
	"fmt"
	"net/url"
	"strings"

	"golang.org/x/text/encoding/simplifiedchinese"
	"mytools/internal/tools"
)

const (
	keyCharset     = "charset"
	keyAuto        = "auto"
	keySpaceAsPlus = "spaceAsPlus"
	keyPlusAsSpace = "plusAsSpace"
)

type tool struct{}

// New returns the URL encode/decode tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "url-encode",
		Title:       "UrlEncode编码/解码",
		Description: "URL 编解码，支持空格按 + 或 %20 处理与 GB2312 字符集",
		Category:    "encode",
		Icon:        "URL",
		Color:       "cyan",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return map[string]any{
		keyCharset:     "utf-8",
		keyAuto:        "off",
		keySpaceAsPlus: true,
		keyPlusAsSpace: true,
	}
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "encode":
		encoded, err := encode(
			req.Text,
			stringSetting(req.Options, keyCharset, "utf-8"),
			boolSetting(req.Options, keySpaceAsPlus, true),
		)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: encoded}, nil

	case "decode":
		decoded, err := decode(
			req.Text,
			stringSetting(req.Options, keyCharset, "utf-8"),
			boolSetting(req.Options, keyPlusAsSpace, true),
		)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: decoded}, nil

	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

func encode(text, charset string, spaceAsPlus bool) (string, error) {
	data := []byte(text)
	if charset == "gb2312" {
		converted, err := simplifiedchinese.GBK.NewEncoder().Bytes(data)
		if err != nil {
			return "", fmt.Errorf("GB2312 编码失败: %w", err)
		}
		data = converted
	}

	var out strings.Builder
	for _, value := range data {
		if isUnreserved(value) {
			out.WriteByte(value)
			continue
		}
		if value == ' ' && spaceAsPlus {
			out.WriteByte('+')
			continue
		}
		fmt.Fprintf(&out, "%%%02X", value)
	}
	return out.String(), nil
}

func decode(text, charset string, plusAsSpace bool) (string, error) {
	text = strings.TrimSpace(text)
	if plusAsSpace {
		text = strings.ReplaceAll(text, "+", " ")
	}
	decoded, err := url.PathUnescape(text)
	if err != nil {
		return "", fmt.Errorf("URL 解码失败: %w", err)
	}

	data := []byte(decoded)
	if charset == "gb2312" {
		converted, err := simplifiedchinese.GBK.NewDecoder().Bytes(data)
		if err != nil {
			return "", fmt.Errorf("GB2312 解码失败: %w", err)
		}
		data = converted
	}
	return string(data), nil
}

func isUnreserved(value byte) bool {
	return value >= 'A' && value <= 'Z' ||
		value >= 'a' && value <= 'z' ||
		value >= '0' && value <= '9' ||
		value == '-' || value == '_' || value == '.' || value == '~'
}

func stringSetting(options map[string]any, key, fallback string) string {
	if value, ok := options[key].(string); ok && value != "" {
		return value
	}
	return fallback
}

func boolSetting(options map[string]any, key string, fallback bool) bool {
	if value, ok := options[key].(bool); ok {
		return value
	}
	return fallback
}
