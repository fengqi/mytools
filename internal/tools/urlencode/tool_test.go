package urlencode

import (
	"context"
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
	if meta.ID != "url-encode" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestEncodeDecode(t *testing.T) {
	if got := run(t, "encode", "你好", nil); got != "%E4%BD%A0%E5%A5%BD" {
		t.Fatalf("encode got %q", got)
	}
	if got := run(t, "decode", "%E4%BD%A0%E5%A5%BD", nil); got != "你好" {
		t.Fatalf("decode got %q", got)
	}
	if got := run(t, "encode", "a-b_.~", nil); got != "a-b_.~" {
		t.Fatalf("unreserved got %q", got)
	}
}

func TestSpaceAndPlusSettings(t *testing.T) {
	if got := run(t, "encode", "a b", nil); got != "a+b" {
		t.Fatalf("space as plus got %q", got)
	}
	if got := run(t, "encode", "a b", map[string]any{"spaceAsPlus": false}); got != "a%20b" {
		t.Fatalf("space as percent got %q", got)
	}
	if got := run(t, "decode", "a+b", nil); got != "a b" {
		t.Fatalf("plus as space got %q", got)
	}
	if got := run(t, "decode", "a+b", map[string]any{"plusAsSpace": false}); got != "a+b" {
		t.Fatalf("plus kept got %q", got)
	}
	if got := run(t, "decode", "a%2Bb", nil); got != "a+b" {
		t.Fatalf("encoded plus got %q", got)
	}
}

func TestGB2312RoundTrip(t *testing.T) {
	options := map[string]any{"charset": "gb2312"}
	encoded := run(t, "encode", "中文", options)
	if encoded != "%D6%D0%CE%C4" {
		t.Fatalf("encoded got %q", encoded)
	}
	if got := run(t, "decode", encoded, options); got != "中文" {
		t.Fatalf("decoded got %q", got)
	}
}

func TestInvalidInput(t *testing.T) {
	if _, err := New().Run(context.Background(), tools.Request{Action: "decode", Text: "%ZZ"}); err == nil {
		t.Fatal("expected a decode error")
	}
	if _, err := New().Run(context.Background(), tools.Request{Action: "nope", Text: "x"}); err == nil {
		t.Fatal("expected an action error")
	}
}
