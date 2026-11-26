// Package jsonformat formats JSON and provides text escaping helpers.
package jsonformat

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"

	"mytools/internal/tools"
)

const (
	keyIndent     = "indent"
	keyIndentSize = "indentSize"
)

var unicodeEscape = regexp.MustCompile(`\\u([0-9a-fA-F]{4})`)

type tool struct{}

// New returns the JSON formatting tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "json-format",
		Title:       "JSON 格式化",
		Description: "JSON 格式化校验、压缩、逐层转义与 Unicode 互转",
		Category:    "dev",
		Icon:        "{}",
		Color:       "violet",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return map[string]any{
		keyIndent:     "space",
		keyIndentSize: 4,
	}
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "format":
		return format(req.Text, req.Options)

	case "minify":
		return minify(req.Text)

	case "escape":
		escaped, err := json.Marshal(req.Text)
		if err != nil {
			return tools.Response{}, fmt.Errorf("转义失败: %w", err)
		}
		return tools.Response{Text: string(escaped)}, nil

	case "unescape":
		var value string
		text := strings.TrimSpace(req.Text)
		if err := json.Unmarshal([]byte(text), &value); err != nil {
			return tools.Response{}, jsonError("去除转义失败：需要合法的 JSON 字符串", []byte(text), err)
		}
		return tools.Response{Text: value}, nil

	case "unicodeToChinese":
		return tools.Response{Text: unicodeToChinese(req.Text)}, nil

	case "chineseToUnicode":
		return tools.Response{Text: chineseToUnicode(req.Text)}, nil

	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

func format(text string, options map[string]any) (tools.Response, error) {
	data := []byte(strings.TrimSpace(text))
	var out bytes.Buffer
	if err := json.Indent(&out, data, "", indentPrefix(options)); err != nil {
		return tools.Response{}, jsonError("JSON 校验失败", data, err)
	}
	return tools.Response{Text: out.String()}, nil
}

func minify(text string) (tools.Response, error) {
	data := []byte(strings.TrimSpace(text))
	var out bytes.Buffer
	if err := json.Compact(&out, data); err != nil {
		return tools.Response{}, jsonError("JSON 校验失败", data, err)
	}
	return tools.Response{Text: out.String()}, nil
}

// jsonError turns an encoding/json parse error into a message with line/column.
func jsonError(prefix string, data []byte, err error) error {
	var syntax *json.SyntaxError
	if !errors.As(err, &syntax) {
		return fmt.Errorf("%s：%s", prefix, err)
	}
	line, col := jsonPosition(data, syntax.Offset)
	return fmt.Errorf("%s：第 %d 行第 %d 列附近：%s", prefix, line, col, syntax.Error())
}

// jsonPosition converts a SyntaxError.Offset (bytes read when the error
// occurred, so the problem character sits at offset-1) into a 1-based
// line and rune column.
func jsonPosition(data []byte, offset int64) (line, col int) {
	pos := max(int(offset)-1, 0)
	if pos > len(data) {
		pos = len(data)
	}
	before := data[:pos]
	line = 1 + bytes.Count(before, []byte("\n"))
	if idx := bytes.LastIndexByte(before, '\n'); idx >= 0 {
		col = utf8.RuneCountInString(string(before[idx+1:])) + 1
	} else {
		col = utf8.RuneCountInString(string(before)) + 1
	}
	return line, col
}

func indentPrefix(options map[string]any) string {
	if value, ok := options[keyIndent].(string); ok && value == "tab" {
		return "\t"
	}

	size := 4
	switch value := options[keyIndentSize].(type) {
	case float64:
		size = int(value)
	case int:
		size = value
	case string:
		if parsed, err := strconv.Atoi(value); err == nil {
			size = parsed
		}
	}
	switch size {
	case 2, 4, 8:
		return strings.Repeat(" ", size)
	default:
		return strings.Repeat(" ", 4)
	}
}

func unicodeToChinese(text string) string {
	matches := unicodeEscape.FindAllStringSubmatchIndex(text, -1)
	if len(matches) == 0 {
		return text
	}

	var out strings.Builder
	last := 0
	for _, match := range matches {
		out.WriteString(text[last:match[0]])
		high, _ := strconv.ParseUint(text[match[2]:match[3]], 16, 16)
		if high >= 0xD800 && high <= 0xDBFF {
			rest := text[match[1]:]
			if len(rest) >= 6 && strings.HasPrefix(rest, `\u`) {
				if low, err := strconv.ParseUint(rest[2:6], 16, 16); err == nil && low >= 0xDC00 && low <= 0xDFFF {
					out.WriteRune(utf16.DecodeRune(rune(high), rune(low)))
					last = match[1] + 6
					continue
				}
			}
		}
		out.WriteRune(rune(high))
		last = match[1]
	}
	out.WriteString(text[last:])
	return out.String()
}

func chineseToUnicode(text string) string {
	var out strings.Builder
	for _, char := range text {
		if isChinese(char) {
			if char <= 0xFFFF {
				fmt.Fprintf(&out, `\u%04X`, char)
			} else {
				for _, unit := range utf16.Encode([]rune{char}) {
					fmt.Fprintf(&out, `\u%04X`, unit)
				}
			}
			continue
		}
		out.WriteRune(char)
	}
	return out.String()
}

func isChinese(char rune) bool {
	return char >= 0x3400 && char <= 0x9FFF ||
		char >= 0xF900 && char <= 0xFAFF ||
		char >= 0x3000 && char <= 0x303F ||
		char >= 0xFF00 && char <= 0xFFEF
}
