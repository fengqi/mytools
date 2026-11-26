package jsonformat

import (
	"context"
	"strings"
	"testing"

	"mytools/internal/tools"
)

func run(t *testing.T, action, text string, options map[string]any) string {
	t.Helper()
	result, err := New().Run(context.Background(), tools.Request{
		Action:  action,
		Text:    text,
		Options: options,
	})
	if err != nil {
		t.Fatal(err)
	}
	return result.Text
}

func TestMeta(t *testing.T) {
	meta := New().Meta()
	if meta.ID != "json-format" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestFormatIndent(t *testing.T) {
	input := `{"name":"风息","items":[1,2]}`
	want4 := "{\n    \"name\": \"风息\",\n    \"items\": [\n        1,\n        2\n    ]\n}"
	if got := run(t, "format", input, nil); got != want4 {
		t.Fatalf("default indent got %q", got)
	}
	want2 := "{\n  \"name\": \"风息\",\n  \"items\": [\n    1,\n    2\n  ]\n}"
	if got := run(t, "format", input, map[string]any{"indentSize": float64(2)}); got != want2 {
		t.Fatalf("space 2 got %q", got)
	}
	wantTab := "{\n\t\"name\": \"风息\",\n\t\"items\": [\n\t\t1,\n\t\t2\n\t]\n}"
	if got := run(t, "format", input, map[string]any{"indent": "tab"}); got != wantTab {
		t.Fatalf("tab got %q", got)
	}
	want8 := "{\n        \"a\": 1\n}"
	if got := run(t, "format", `{"a":1}`, map[string]any{"indentSize": float64(8)}); got != want8 {
		t.Fatalf("space 8 got %q", got)
	}
}

func TestMinify(t *testing.T) {
	input := "{\n  \"a\": 1,\n  \"b\": [2, 3]\n}"
	if got := run(t, "minify", input, nil); got != `{"a":1,"b":[2,3]}` {
		t.Fatalf("minify got %q", got)
	}
}

func TestEscapeLayers(t *testing.T) {
	original := `{"a":1}`
	once := run(t, "escape", original, nil)
	if once == original || !strings.HasPrefix(once, `"`) {
		t.Fatalf("first escape got %q", once)
	}
	twice := run(t, "escape", once, nil)
	if twice == once {
		t.Fatalf("second escape did not add a layer: %q", twice)
	}
	if got := run(t, "unescape", twice, nil); got != once {
		t.Fatalf("unescape once got %q", got)
	}
	if got := run(t, "unescape", once, nil); got != original {
		t.Fatalf("unescape twice got %q", got)
	}
}

func TestUnicodeRoundTrip(t *testing.T) {
	original := "你好，世界"
	escaped := run(t, "chineseToUnicode", original, nil)
	if escaped != `\u4F60\u597D\uFF0C\u4E16\u754C` {
		t.Fatalf("escaped got %q", escaped)
	}
	if got := run(t, "unicodeToChinese", escaped, nil); got != original {
		t.Fatalf("decoded got %q", got)
	}
}

func TestInvalidInput(t *testing.T) {
	cases := []struct {
		action string
		text   string
	}{
		{action: "format", text: "{bad}"},
		{action: "minify", text: "{bad}"},
		{action: "unescape", text: "plain text"},
		{action: "nope", text: "x"},
	}
	for _, tc := range cases {
		if _, err := New().Run(context.Background(), tools.Request{Action: tc.action, Text: tc.text}); err == nil {
			t.Fatalf("expected error for %s %q", tc.action, tc.text)
		}
	}
}

func TestJSONErrorPosition(t *testing.T) {
	data := []byte("{\n  \"名字\": @\n}")
	line, col := jsonPosition(data, 15) // SyntaxError.Offset 指向 '@' 的下一字节；'@' 在第 2 行第 9 列
	if line != 2 || col != 9 {
		t.Fatalf("jsonPosition got (%d, %d), want (2, 9)", line, col)
	}

	_, err := New().Run(context.Background(), tools.Request{Action: "format", Text: "{\n  \"a\": 1,\n  \"b\": @bad\n}"})
	if err == nil {
		t.Fatal("expected error")
	}
	msg := err.Error()
	if !strings.Contains(msg, "第 3 行") || !strings.Contains(msg, "invalid character") {
		t.Fatalf("error message missing position/detail: %s", msg)
	}

	_, err = New().Run(context.Background(), tools.Request{Action: "unescape", Text: "plain text"})
	if err == nil {
		t.Fatal("expected unescape error")
	}
	if msg = err.Error(); !strings.Contains(msg, "第 1 行第 1 列") {
		t.Fatalf("unescape error message missing position: %s", msg)
	}
}
