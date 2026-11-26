package timestamp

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
	if meta.ID != "timestamp" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestNow(t *testing.T) {
	if got := run(t, "now", "", nil); len(got) != 10 {
		t.Fatalf("seconds timestamp got %q", got)
	}
	if got := run(t, "now", "", map[string]any{"unit": "ms"}); len(got) != 13 {
		t.Fatalf("milliseconds timestamp got %q", got)
	}
}

func TestTimestampToDate(t *testing.T) {
	if got := run(t, "timestampToDate", "1795681325", nil); got != "2026-11-26 16:22:05" {
		t.Fatalf("seconds got %q", got)
	}
	options := map[string]any{"unit": "ms"}
	if got := run(t, "timestampToDate", "1795681325000", options); got != "2026-11-26 16:22:05" {
		t.Fatalf("milliseconds got %q", got)
	}
	options = map[string]any{"timezone": "UTC"}
	if got := run(t, "timestampToDate", "1795681325", options); got != "2026-11-26 08:22:05" {
		t.Fatalf("UTC got %q", got)
	}
}

func TestDateToTimestamp(t *testing.T) {
	if got := run(t, "dateToTimestamp", "2026-11-26 16:22:05", nil); got != "1795681325" {
		t.Fatalf("seconds got %q", got)
	}
	options := map[string]any{"unit": "ms"}
	if got := run(t, "dateToTimestamp", "2026-11-26 16:22:05", options); got != "1795681325000" {
		t.Fatalf("milliseconds got %q", got)
	}
	options = map[string]any{"timezone": "UTC"}
	if got := run(t, "dateToTimestamp", "2026-11-26 08:22:05", options); got != "1795681325" {
		t.Fatalf("UTC got %q", got)
	}
}

func TestBatchConvert(t *testing.T) {
	got := run(t, "batchTimestampToDate", "1795681323\n1795681438", nil)
	want := "2026-11-26 16:22:03\n2026-11-26 16:23:58"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}

	got = run(t, "batchDateToTimestamp", "2026-11-26 16:22:03\n2026-11-26 16:23:58", nil)
	want = "1795681323\n1795681438"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestInvalidInput(t *testing.T) {
	cases := []struct {
		action  string
		text    string
		options map[string]any
	}{
		{action: "timestampToDate", text: "abc"},
		{action: "dateToTimestamp", text: "not-a-date"},
		{action: "timestampToDate", text: "1", options: map[string]any{"timezone": "Bad/Zone"}},
		{action: "batchTimestampToDate", text: "1795681325\nbad"},
		{action: "nope", text: "x"},
	}
	for _, tc := range cases {
		if _, err := New().Run(context.Background(), tools.Request{
			Action: tc.action, Text: tc.text, Options: tc.options,
		}); err == nil {
			t.Fatalf("expected error for %s %q", tc.action, tc.text)
		}
	}
}
