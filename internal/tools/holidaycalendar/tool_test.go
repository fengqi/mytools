package holidaycalendar

import (
	"context"
	"testing"

	"mytools/internal/tools"
)

func TestMeta(t *testing.T) {
	meta := New().Meta()
	if meta.ID != "holiday-calendar" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestUnknownAction(t *testing.T) {
	_, err := New().Run(context.Background(), tools.Request{Action: "nope"})
	if err == nil {
		t.Fatal("expected error for unknown action")
	}
}

func TestYearFromOptions(t *testing.T) {
	year, err := yearFromOptions(map[string]any{"year": float64(2026)})
	if err != nil || year != 2026 {
		t.Fatalf("got year %d err %v", year, err)
	}
	if _, err := yearFromOptions(map[string]any{}); err == nil {
		t.Fatal("expected error for missing year")
	}
	if _, err := yearFromOptions(map[string]any{"year": "2026"}); err == nil {
		t.Fatal("expected error for non-number year")
	}
	if _, err := yearFromOptions(map[string]any{"year": float64(1800)}); err == nil {
		t.Fatal("expected error for out-of-range year")
	}
}

func TestParseHolidayYear(t *testing.T) {
	data := []byte(`{
		"year": 2026,
		"days": [
			{"name": "元旦", "date": "2026-01-01", "isOffDay": true},
			{"name": "元旦", "date": "2026-01-02", "isOffDay": true},
			{"name": "春节", "date": "2026-02-15", "isOffDay": false}
		]
	}`)
	parsed, err := parseHolidayYear(2026, data)
	if err != nil {
		t.Fatal(err)
	}
	if len(parsed.Days) != 3 {
		t.Fatalf("expected 3 days, got %d", len(parsed.Days))
	}
	if parsed.Days[2].Name != "春节" || parsed.Days[2].IsOffDay {
		t.Fatalf("unexpected day entry: %+v", parsed.Days[2])
	}
}

func TestParseHolidayYearErrors(t *testing.T) {
	if _, err := parseHolidayYear(2026, []byte(`not json`)); err == nil {
		t.Fatal("expected error for broken json")
	}
	if _, err := parseHolidayYear(2027, []byte(`{"year":2026,"days":[]}`)); err == nil {
		t.Fatal("expected error for year mismatch")
	}
	if _, err := parseHolidayYear(2026, []byte(`{"year":2026,"days":[{"name":"元旦","date":"2026-1-1","isOffDay":true}]}`)); err == nil {
		t.Fatal("expected error for bad date")
	}
	if _, err := parseHolidayYear(2026, []byte(`{"year":2026,"days":[{"name":"","date":"2026-01-01","isOffDay":true}]}`)); err == nil {
		t.Fatal("expected error for empty name")
	}
}
