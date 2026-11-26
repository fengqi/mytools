package base64tool

import (
	"encoding/hex"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf16"

	"golang.org/x/text/encoding/simplifiedchinese"
)

const (
	keyCharset            = "charset"
	keyVariant            = "variant"
	keyAuto               = "auto"
	keyDecodeFormat       = "decodeFormat"
	keyDecodeSpace        = "decodeSpace"
	keyEncodeInputFormat  = "encodeInputFormat"
	keyEncodeOutputFormat = "encodeOutputFormat"
	keyReplacePlus        = "replacePlus"
	keyReplaceSlash       = "replaceSlash"
	keyReplaceEqual       = "replaceEqual"
	keyReplaceEqualWith   = "replaceEqualWith"
	keyReplaceOnDecode    = "replaceOnDecode"
)

const urlUnreserved = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()"

// DefaultSettings is the initial state of the settings dialog.
func DefaultSettings() map[string]any {
	return map[string]any{
		keyCharset:            "utf-8",
		keyAuto:               "off",
		keyDecodeFormat:       "text",
		keyDecodeSpace:        false,
		keyEncodeInputFormat:  "text",
		keyEncodeOutputFormat: "plain",
		keyReplacePlus:        false,
		keyReplaceSlash:       false,
		keyReplaceEqual:       false,
		keyReplaceEqualWith:   "",
		keyReplaceOnDecode:    true,
	}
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

func inputBytes(text, charset, format string) ([]byte, error) {
	if charset == "gb2312" {
		return simplifiedchinese.GBK.NewEncoder().Bytes([]byte(text))
	}
	switch format {
	case "text":
		return []byte(text), nil
	case "hex":
		return parseHexBytes(text)
	case "object":
		return parseObjectBytes(text)
	default:
		return nil, fmt.Errorf("未知的编码输入格式 %q", format)
	}
}

func parseHexBytes(text string) ([]byte, error) {
	fields := strings.FieldsFunc(text, func(r rune) bool {
		return r == ' ' || r == '\n' || r == '\t' || r == ','
	})
	out := make([]byte, 0, len(fields))
	for _, field := range fields {
		field = strings.TrimPrefix(strings.TrimPrefix(strings.TrimSpace(field), "0x"), "0X")
		if field == "" {
			continue
		}
		if len(field)%2 != 0 {
			field = "0" + field
		}
		value, err := hex.DecodeString(field)
		if err != nil {
			return nil, fmt.Errorf("十六进制输入无效: %w", err)
		}
		out = append(out, value...)
	}
	return out, nil
}

func parseObjectBytes(text string) ([]byte, error) {
	trimmed := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(text), "{"), "}")
	out := make([]byte, 0)
	for part := range strings.SplitSeq(trimmed, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		value, err := strconv.ParseUint(part, 0, 8)
		if err != nil {
			value, err = strconv.ParseUint(part, 16, 8)
		}
		if err != nil {
			return nil, fmt.Errorf("字节列表输入无效: %w", err)
		}
		out = append(out, byte(value))
	}
	return out, nil
}

func replaceSymbols(encoded string, options map[string]any) string {
	if boolSetting(options, keyReplacePlus, false) {
		encoded = strings.ReplaceAll(encoded, "+", "-")
	}
	if boolSetting(options, keyReplaceSlash, false) {
		encoded = strings.ReplaceAll(encoded, "/", "_")
	}
	if boolSetting(options, keyReplaceEqual, false) {
		replacement, _ := options[keyReplaceEqualWith].(string)
		encoded = strings.ReplaceAll(encoded, "=", replacement)
	}
	return encoded
}

func restoreSymbols(text string, options map[string]any) string {
	if !boolSetting(options, keyReplaceOnDecode, true) {
		return text
	}
	if boolSetting(options, keyReplaceEqual, false) {
		replacement, _ := options[keyReplaceEqualWith].(string)
		if replacement != "" {
			text = strings.ReplaceAll(text, replacement, "=")
		}
	}
	if boolSetting(options, keyReplaceSlash, false) {
		text = strings.ReplaceAll(text, "_", "/")
	}
	if boolSetting(options, keyReplacePlus, false) {
		text = strings.ReplaceAll(text, "-", "+")
	}
	return text
}

func urlDecodeIfNeeded(text string) string {
	if !strings.Contains(text, "%") {
		return text
	}
	decoded, err := url.PathUnescape(text)
	if err != nil {
		return text
	}
	return decoded
}

// padBase64 restores trailing "=" for padded variants when the input was
// copied without them. Raw variants are intentionally left unpadded.
func padBase64(text, variant string) string {
	if variant == "rawstd" || variant == "rawurl" {
		return text
	}
	text = strings.TrimSpace(text)
	// Go's decoder ignores CRLF, so they must not count towards padding length.
	text = strings.NewReplacer("\r", "", "\n", "").Replace(text)
	switch len(text) % 4 {
	case 2:
		return text + "=="
	case 3:
		return text + "="
	default:
		return text
	}
}

func urlEncodeOutput(text string) string {
	var out strings.Builder
	for i := 0; i < len(text); i++ {
		char := text[i]
		if strings.IndexByte(urlUnreserved, char) >= 0 {
			out.WriteByte(char)
		} else {
			fmt.Fprintf(&out, "%%%02X", char)
		}
	}
	return out.String()
}

func decodeOutput(data []byte, charset, format string, space bool) (string, error) {
	if charset == "gb2312" {
		decoded, err := simplifiedchinese.GBK.NewDecoder().Bytes(data)
		if err != nil {
			return "", fmt.Errorf("GB2312 解码失败: %w", err)
		}
		return string(decoded), nil
	}

	separator := ""
	if space {
		separator = " "
	}
	text := string(data)
	switch format {
	case "text":
		return text, nil
	case "hex":
		parts := make([]string, 0, len(data))
		for _, value := range data {
			parts = append(parts, fmt.Sprintf("%02X", value))
		}
		return strings.Join(parts, separator), nil
	case "unicode":
		var out strings.Builder
		for i, unit := range utf16.Encode([]rune(text)) {
			if i > 0 {
				out.WriteString(separator)
			}
			fmt.Fprintf(&out, "\\u%04X", unit)
		}
		return out.String(), nil
	case "numeric":
		var out strings.Builder
		for i, r := range text {
			if i > 0 {
				out.WriteString(separator)
			}
			fmt.Fprintf(&out, "&#%d;", r)
		}
		return out.String(), nil
	case "object":
		parts := make([]string, 0, len(data))
		for _, value := range data {
			parts = append(parts, fmt.Sprintf("0x%02X", value))
		}
		separator = ","
		if space {
			separator = ", "
		}
		return "{" + strings.Join(parts, separator) + "}", nil
	default:
		return "", fmt.Errorf("未知的解码输出格式 %q", format)
	}
}
