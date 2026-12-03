package passgen

import (
	"context"
	"strings"
	"testing"

	"mytools/internal/tools"
)

func opts(settings map[string]any) tools.Request {
	return tools.Request{Action: "generate", Options: settings}
}

func optsWith(settings map[string]any, key string, value any) tools.Request {
	merged := map[string]any{}
	for k, v := range settings {
		merged[k] = v
	}
	merged[key] = value
	return opts(merged)
}

func generate(t *testing.T, req tools.Request) string {
	t.Helper()
	resp, err := New().Run(context.Background(), req)
	if err != nil {
		t.Fatalf("Run() error = %v", err)
	}
	return resp.Text
}

func TestDefaultGeneration(t *testing.T) {
	for i := 0; i < 100; i++ {
		password := generate(t, opts(map[string]any{}))
		if len(password) != 12 {
			t.Fatalf("默认长度应为 12，得到 %d: %q", len(password), password)
		}
		if countAny(password, digitPool) < 2 {
			t.Fatalf("默认应至少含 2 个数字: %q", password)
		}
		if countAny(password, symbolPool) < 2 {
			t.Fatalf("默认应至少含 2 个特殊字符: %q", password)
		}
	}
}

func TestLengthClamp(t *testing.T) {
	if got := generate(t, optsWith(map[string]any{}, keyLength, 0)); len(got) != minLength {
		t.Fatalf("长度 0 应回落到最小值 %d，得到 %d", minLength, len(got))
	}
	if got := generate(t, optsWith(map[string]any{}, keyLength, 999)); len(got) != maxLength {
		t.Fatalf("长度 999 应回升到最大值 %d，得到 %d", maxLength, len(got))
	}
}

func TestAvoidAmbiguous(t *testing.T) {
	for i := 0; i < 200; i++ {
		password := generate(t, optsWith(map[string]any{}, keyLength, 64))
		for _, r := range ambiguousChars {
			if strings.ContainsRune(password, r) {
				t.Fatalf("避免易混淆字符时不应出现 %q: %q", r, password)
			}
		}
	}
}

func TestAllowAmbiguous(t *testing.T) {
	options := map[string]any{keyAvoidAmbiguous: false, keyLength: 64}
	seen := false
	for i := 0; i < 500 && !seen; i++ {
		if strings.ContainsAny(generate(t, opts(options)), ambiguousChars) {
			seen = true
		}
	}
	if !seen {
		t.Fatal("关闭避免易混淆后 500 次内应出现易混淆字符")
	}
}

func TestMinCounts(t *testing.T) {
	options := map[string]any{keyLength: 10, keyMinDigits: 5, keyMinSymbols: 3}
	password := generate(t, opts(options))
	if got := countAny(password, digitPool); got < 5 {
		t.Fatalf("应至少含 5 个数字，得到 %d: %q", got, password)
	}
	if got := countAny(password, symbolPool); got < 3 {
		t.Fatalf("应至少含 3 个特殊字符，得到 %d: %q", got, password)
	}
}

func TestDisabledPoolIgnoresMinCount(t *testing.T) {
	options := map[string]any{keyLength: 10, keySymbol: false, keyMinSymbols: 4}
	password := generate(t, opts(options))
	if got := countAny(password, symbolPool); got != 0 {
		t.Fatalf("关闭特殊字符后不应出现特殊字符，得到 %d 个: %q", got, password)
	}
}

func TestOnlySymbols(t *testing.T) {
	options := map[string]any{
		keyLength: 8, keyUpper: false, keyLower: false, keyDigit: false, keyMinDigits: 0, keyMinSymbols: 2,
	}
	password := generate(t, opts(options))
	if countAny(password, symbolPool) != 8 {
		t.Fatalf("只开特殊字符时密码应全为特殊字符: %q", password)
	}
}

func TestNoPoolsError(t *testing.T) {
	options := map[string]any{keyUpper: false, keyLower: false, keyDigit: false, keySymbol: false}
	_, err := New().Run(context.Background(), opts(options))
	if err == nil {
		t.Fatal("全部字符集关闭时应返回错误")
	}
}

func TestUnsupportedAction(t *testing.T) {
	_, err := New().Run(context.Background(), tools.Request{Action: "encode"})
	if err == nil {
		t.Fatal("不支持的操作应返回错误")
	}
}

func TestUniqueness(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		password := generate(t, opts(map[string]any{keyLength: 16}))
		if seen[password] {
			t.Fatalf("200 次内出现重复密码: %q", password)
		}
		seen[password] = true
	}
}

func countAny(text, pool string) int {
	count := 0
	for _, r := range text {
		if strings.ContainsRune(pool, r) {
			count++
		}
	}
	return count
}
