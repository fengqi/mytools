// Package passgen implements the random password generator.
package passgen

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"strings"

	"mytools/internal/tools"
)

const (
	keyLength         = "length"
	keyUpper          = "upper"
	keyLower          = "lower"
	keyDigit          = "digit"
	keySymbol         = "symbol"
	keyMinDigits      = "minDigits"
	keyMinSymbols     = "minSymbols"
	keyAvoidAmbiguous = "avoidAmbiguous"
)

const (
	minLength = 6
	maxLength = 128
)

const (
	upperPool  = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	lowerPool  = "abcdefghijklmnopqrstuvwxyz"
	digitPool  = "0123456789"
	symbolPool = "!@#$%^&*"
	// ambiguousChars are the visually confusing characters removed when
	// avoidAmbiguous is enabled: capital i, lowercase L, one, capital O,
	// lowercase o, zero.
	ambiguousChars = "Il1O0o"
)

type tool struct{}

// New returns the password generator tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "password-gen",
		Title:       "密码生成器",
		Description: "生成随机密码，可配置长度、字符集与最少数字/符号个数",
		Category:    "daily",
		Icon:        "🔑",
		Color:       "green",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return map[string]any{
		keyLength:         12,
		keyUpper:          true,
		keyLower:          true,
		keyDigit:          true,
		keySymbol:         true,
		keyMinDigits:      2,
		keyMinSymbols:     2,
		keyAvoidAmbiguous: true,
	}
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	if req.Action != "generate" {
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}

	length := intSetting(req.Options, keyLength, 12, minLength, maxLength)
	upper := boolSetting(req.Options, keyUpper, true)
	lower := boolSetting(req.Options, keyLower, true)
	digit := boolSetting(req.Options, keyDigit, true)
	symbol := boolSetting(req.Options, keySymbol, true)
	minDigits := intSetting(req.Options, keyMinDigits, 2, 0, length)
	minSymbols := intSetting(req.Options, keyMinSymbols, 2, 0, length)
	avoidAmbiguous := boolSetting(req.Options, keyAvoidAmbiguous, true)

	stripAmbiguous := func(pool string) string {
		if !avoidAmbiguous {
			return pool
		}
		return strings.Map(func(r rune) rune {
			if strings.ContainsRune(ambiguousChars, r) {
				return -1
			}
			return r
		}, pool)
	}

	upperChars := stripAmbiguous(upperPool)
	lowerChars := stripAmbiguous(lowerPool)
	digitChars := stripAmbiguous(digitPool)
	symbolChars := stripAmbiguous(symbolPool)

	if !digit {
		minDigits = 0
	}
	if !symbol {
		minSymbols = 0
	}
	if minDigits+minSymbols > length {
		return tools.Response{}, fmt.Errorf("长度 %d 放不下最少 %d 个数字 + %d 个特殊字符", length, minDigits, minSymbols)
	}

	var all strings.Builder
	if upper {
		all.WriteString(upperChars)
	}
	if lower {
		all.WriteString(lowerChars)
	}
	if digit {
		all.WriteString(digitChars)
	}
	if symbol {
		all.WriteString(symbolChars)
	}
	if all.Len() == 0 {
		return tools.Response{}, fmt.Errorf("请至少勾选一种字符类型")
	}

	chars := make([]byte, 0, length)
	for i := 0; i < minDigits; i++ {
		chars = append(chars, pick(digitChars))
	}
	for i := 0; i < minSymbols; i++ {
		chars = append(chars, pick(symbolChars))
	}
	pool := all.String()
	for len(chars) < length {
		chars = append(chars, pick(pool))
	}
	shuffle(chars)

	return tools.Response{Text: string(chars)}, nil
}

// pick returns a cryptographically random byte from pool.
func pick(pool string) byte {
	n, err := rand.Int(rand.Reader, big.NewInt(int64(len(pool))))
	if err != nil {
		panic("passgen: crypto/rand unavailable: " + err.Error())
	}
	return pool[n.Int64()]
}

// shuffle applies a Fisher-Yates shuffle driven by crypto/rand.
func shuffle(chars []byte) {
	for i := len(chars) - 1; i > 0; i-- {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(i+1)))
		if err != nil {
			panic("passgen: crypto/rand unavailable: " + err.Error())
		}
		j := int(n.Int64())
		chars[i], chars[j] = chars[j], chars[i]
	}
}

func intSetting(options map[string]any, key string, fallback, min, max int) int {
	value := fallback
	switch v := options[key].(type) {
	case float64:
		value = int(v)
	case int:
		value = v
	}
	if value < min {
		value = min
	}
	if value > max {
		value = max
	}
	return value
}

func boolSetting(options map[string]any, key string, fallback bool) bool {
	if value, ok := options[key].(bool); ok {
		return value
	}
	return fallback
}
