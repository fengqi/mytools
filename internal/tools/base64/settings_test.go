package base64tool

import (
	"context"
	"testing"

	"mytools/internal/tools"
)

func run(t *testing.T, action, text string, options map[string]any) string {
	t.Helper()
	result, err := New().Run(context.Background(), tools.Request{Action: action, Text: text, Options: options})
	if err != nil {
		t.Fatal(err)
	}
	return result.Text
}

func TestHexInputAndOutput(t *testing.T) {
	encoded := run(t, "encode", "41 42", map[string]any{"encodeInputFormat": "hex"})
	if encoded != "QUI=" {
		t.Fatalf("encode got %q", encoded)
	}
	decoded := run(t, "decode", encoded, map[string]any{"decodeFormat": "hex", "decodeSpace": true})
	if decoded != "41 42" {
		t.Fatalf("decode got %q", decoded)
	}
}

func TestUnicodeAndNumericOutput(t *testing.T) {
	if got := run(t, "decode", run(t, "encode", "你好", nil), map[string]any{"decodeFormat": "unicode", "decodeSpace": true}); got != `\u4F60 \u597D` {
		t.Fatalf("unicode got %q", got)
	}
	if got := run(t, "decode", run(t, "encode", "你", nil), map[string]any{"decodeFormat": "numeric"}); got != "&#20320;" {
		t.Fatalf("numeric got %q", got)
	}
}

func TestObjectOutput(t *testing.T) {
	encoded := run(t, "encode", "AB", nil)
	if got := run(t, "decode", encoded, map[string]any{"decodeFormat": "object", "decodeSpace": true}); got != "{0x41, 0x42}" {
		t.Fatalf("object got %q", got)
	}
}

func TestSymbolReplacementAndURLOutput(t *testing.T) {
	options := map[string]any{
		"replacePlus":        true,
		"replaceEqual":       true,
		"replaceEqualWith":   "_",
		"encodeOutputFormat": "url",
	}
	encoded := run(t, "encode", "\xfb\xef", options)
	if encoded != "--8_" {
		t.Fatalf("encoded got %q", encoded)
	}
	decoded := run(t, "decode", encoded, map[string]any{
		"replacePlus":      true,
		"replaceEqual":     true,
		"replaceEqualWith": "_",
		"decodeFormat":     "hex",
	})
	if decoded != "FBEF" {
		t.Fatalf("decoded got %q", decoded)
	}
}

func TestEmptyEqualReplacementRoundTrip(t *testing.T) {
	options := map[string]any{
		"replaceEqual":     true,
		"replaceEqualWith": "",
	}
	encoded := run(t, "encode", "\xfb\xef", options)
	if encoded != "++8" {
		t.Fatalf("encoded got %q", encoded)
	}
	decoded := run(t, "decode", encoded, options)
	if decoded != "\xfb\xef" {
		t.Fatalf("decoded got %q", decoded)
	}
}

func TestGB2312RoundTrip(t *testing.T) {
	options := map[string]any{"charset": "gb2312"}
	encoded := run(t, "encode", "中文", options)
	decoded := run(t, "decode", encoded, options)
	if decoded != "中文" {
		t.Fatalf("got %q", decoded)
	}
	// With GB2312 the output format setting is ignored.
	formatted := run(t, "decode", encoded, map[string]any{"charset": "gb2312", "decodeFormat": "hex"})
	if formatted != "中文" {
		t.Fatalf("formatted got %q", formatted)
	}
}
