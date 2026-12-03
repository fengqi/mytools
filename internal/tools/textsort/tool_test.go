package textsort

import (
	"context"
	"testing"

	"mytools/internal/tools"
)

func run(t *testing.T, action, text string, options map[string]any) string {
	t.Helper()
	resp, err := New().Run(context.Background(), tools.Request{Action: action, Text: text, Options: options})
	if err != nil {
		t.Fatalf("Run(%q) error: %v", action, err)
	}
	return resp.Text
}

func TestSortByFirstAlphanumeric(t *testing.T) {
	input := "- dad\n apple\n3three\n_banana"
	got := run(t, "asc", input, nil)
	// Keys: '3'(0x33) < 'a' < 'b' < 'd', digits sort before letters.
	want := "3three\n apple\n_banana\n- dad"
	if got != want {
		t.Errorf("asc = %q, want %q", got, want)
	}
	if back := run(t, "desc", got, nil); back != "- dad\n_banana\n apple\n3three" {
		t.Errorf("desc of asc result = %q, want exact reverse %q", back, "- dad\n_banana\n apple\n3three")
	}
}

func TestCaseInsensitiveDefault(t *testing.T) {
	got := run(t, "asc", "banana\nApple\ncherry", nil)
	want := "Apple\nbanana\ncherry"
	if got != want {
		t.Errorf("asc = %q, want %q", got, want)
	}
}

func TestCaseSensitive(t *testing.T) {
	got := run(t, "asc", "banana\nApple", map[string]any{"ignoreCase": false})
	want := "Apple\nbanana"
	if got != want {
		t.Errorf("asc = %q, want %q", got, want)
	}
}

func TestKeylessLinesPlacement(t *testing.T) {
	input := "- dad\n\n...\napple"

	if got := run(t, "asc", input, nil); got != "apple\n- dad\n\n..." {
		t.Errorf("asc default = %q, want keyless lines at end", got)
	}
	if got := run(t, "asc", input, map[string]any{"noKeyLine": "front"}); got != "\n...\napple\n- dad" {
		t.Errorf("asc front = %q, want keyless lines at front", got)
	}
	if got := run(t, "desc", input, nil); got != "...\n\n- dad\napple" {
		t.Errorf("desc default = %q, want exact reverse of ascending", got)
	}
}

func TestStableOrderOnEqualKeys(t *testing.T) {
	got := run(t, "asc", "- dog\n- dad\ndone", nil)
	want := "- dog\n- dad\ndone"
	if got != want {
		t.Errorf("asc = %q, want stable original order %q", got, want)
	}
}

func TestUnsupportedAction(t *testing.T) {
	if _, err := New().Run(context.Background(), tools.Request{Action: "encode"}); err == nil {
		t.Fatal("expected error for unsupported action")
	}
}
