package base64tool

import (
	"context"
	"testing"

	"mytools/internal/tools"
)

func TestEncodeDecode(t *testing.T) {
	tool := New()
	encoded, err := tool.Run(context.Background(), tools.Request{Action: "encode", Text: "hello 风息"})
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := tool.Run(context.Background(), tools.Request{Action: "decode", Text: encoded.Text})
	if err != nil {
		t.Fatal(err)
	}
	if decoded.Text != "hello 风息" {
		t.Fatalf("got %q, want %q", decoded.Text, "hello 风息")
	}
}

func TestVariants(t *testing.T) {
	cases := []struct {
		variant string
		want    string
	}{
		{"std", "++8="},
		{"url", "--8="},
		{"rawstd", "++8"},
		{"rawurl", "--8"},
	}
	for _, tc := range cases {
		t.Run(tc.variant, func(t *testing.T) {
			result, err := New().Run(context.Background(), tools.Request{
				Action:  "encode",
				Text:    "\xfb\xef", // produces + in standard Base64 and - in URL variant
				Options: map[string]any{"variant": tc.variant},
			})
			if err != nil {
				t.Fatal(err)
			}
			if result.Text != tc.want {
				t.Fatalf("got %q, want %q", result.Text, tc.want)
			}
		})
	}
}

func TestDecodeWithoutPadding(t *testing.T) {
	cases := []struct {
		name    string
		encoded string
		want    string
		options map[string]any
	}{
		{name: "one byte", encoded: "QQ", want: "A"},
		{name: "two bytes", encoded: "QUI", want: "AB"},
		{name: "long text", encoded: "aGVsbG8g6aOO5oGvIQ", want: "hello 风息!"},
		{name: "long text one pad", encoded: "aGVsbG8g6aOO5oGvIQ=", want: "hello 风息!"},
		{name: "url variant", encoded: "--8", want: "\xfb\xef", options: map[string]any{"variant": "url"}},
		{name: "with CRLF", encoded: "aGVsbG8g\r\n6aOO5oGvIQ", want: "hello 风息!"},
		{name: "with trailing spaces", encoded: "QQ  ", want: "A"},
		{name: "raw variant", encoded: "++8", want: "\xfb\xef", options: map[string]any{"variant": "rawstd"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			result, err := New().Run(context.Background(), tools.Request{
				Action:  "decode",
				Text:    tc.encoded,
				Options: tc.options,
			})
			if err != nil {
				t.Fatal(err)
			}
			if result.Text != tc.want {
				t.Fatalf("got %q, want %q", result.Text, tc.want)
			}
		})
	}
}

func TestInvalidInput(t *testing.T) {
	if _, err := New().Run(context.Background(), tools.Request{Action: "decode", Text: "!!!"}); err == nil {
		t.Fatal("expected a decode error")
	}
	if _, err := New().Run(context.Background(), tools.Request{Action: "encode", Text: "x", Options: map[string]any{"variant": "bogus"}}); err == nil {
		t.Fatal("expected a variant error")
	}
	if _, err := New().Run(context.Background(), tools.Request{Action: "nope", Text: "x"}); err == nil {
		t.Fatal("expected an action error")
	}
}
