// Package base64tool implements Base64 encoding and decoding.
package base64tool

import (
	"context"
	"encoding/base64"
	"fmt"
	"strings"

	"mytools/internal/tools"
)

type tool struct{}

// New returns the Base64 tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "base64",
		Title:       "Base64 编解码",
		Description: "文本与 Base64 互相转换，支持标准、URL 安全和无填充变体",
		Category:    "encode",
		Icon:        "64",
		Color:       "green",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return DefaultSettings()
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	charset := stringSetting(req.Options, keyCharset, "utf-8")
	encoding, err := encodingFor(req.Options)
	if err != nil {
		return tools.Response{}, err
	}

	switch req.Action {
	case "encode":
		data, err := inputBytes(req.Text, charset, stringSetting(req.Options, keyEncodeInputFormat, "text"))
		if err != nil {
			return tools.Response{}, err
		}
		encoded := replaceSymbols(encoding.EncodeToString(data), req.Options)
		if stringSetting(req.Options, keyEncodeOutputFormat, "plain") == "url" {
			encoded = urlEncodeOutput(encoded)
		}
		return tools.Response{Text: encoded}, nil

	case "decode":
		variant := stringSetting(req.Options, keyVariant, "std")
		text := padBase64(restoreSymbols(urlDecodeIfNeeded(req.Text), req.Options), variant)
		data, err := encoding.DecodeString(strings.TrimSpace(text))
		if err != nil {
			return tools.Response{}, fmt.Errorf("base64 解码失败: %w", err)
		}
		result, err := decodeOutput(
			data,
			charset,
			stringSetting(req.Options, keyDecodeFormat, "text"),
			boolSetting(req.Options, keyDecodeSpace, false),
		)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: result}, nil

	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

func encodingFor(options map[string]any) (*base64.Encoding, error) {
	variant := "std"
	if value, ok := options[keyVariant].(string); ok && value != "" {
		variant = value
	}
	switch variant {
	case "std":
		return base64.StdEncoding, nil
	case "url":
		return base64.URLEncoding, nil
	case "rawstd":
		return base64.RawStdEncoding, nil
	case "rawurl":
		return base64.RawURLEncoding, nil
	default:
		return nil, fmt.Errorf("未知的 Base64 变体 %q", variant)
	}
}
