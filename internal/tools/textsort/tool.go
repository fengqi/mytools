// Package textsort implements line-based text sorting by the first
// alphanumeric character of each line.
package textsort

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"mytools/internal/tools"
)

const (
	keyIgnoreCase = "ignoreCase"
	keyNoKeyLine  = "noKeyLine"
)

type tool struct{}

// New returns the text sort tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "text-sort",
		Title:       "文本排序",
		Description: "按每行首个字母/数字字符对文本行排序，支持正序与倒序",
		Category:    "text",
		Icon:        "⇅",
		Color:       "green",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return map[string]any{
		keyIgnoreCase: true,
		keyNoKeyLine:  "end",
	}
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	var ascending bool
	switch req.Action {
	case "asc":
		ascending = true
	case "desc":
		ascending = false
	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}

	ignoreCase := boolSetting(req.Options, keyIgnoreCase, true)
	noKeyLine := stringSetting(req.Options, keyNoKeyLine, "end")

	return tools.Response{Text: sortLines(req.Text, ascending, ignoreCase, noKeyLine)}, nil
}

// sortLines sorts the input lines. Lines without any [0-9A-Za-z] character
// are grouped together and placed according to noKeyLine. Descending is the
// exact reverse of the ascending result.
func sortLines(text string, ascending, ignoreCase bool, noKeyLine string) string {
	lines := strings.Split(text, "\n")
	keyed := make([]string, 0, len(lines))
	keyless := make([]string, 0)
	for _, line := range lines {
		if lineKey(line, ignoreCase) >= 0 {
			keyed = append(keyed, line)
		} else {
			keyless = append(keyless, line)
		}
	}

	sort.SliceStable(keyed, func(i, j int) bool {
		return lineKey(keyed[i], ignoreCase) < lineKey(keyed[j], ignoreCase)
	})

	if noKeyLine == "front" {
		keyed = append(keyless, keyed...)
	} else {
		keyed = append(keyed, keyless...)
	}

	if !ascending {
		for i, j := 0, len(keyed)-1; i < j; i, j = i+1, j-1 {
			keyed[i], keyed[j] = keyed[j], keyed[i]
		}
	}
	return strings.Join(keyed, "\n")
}

// lineKey returns the first alphanumeric character of the line as a sort
// key, lowercased when ignoreCase is set. It returns -1 when the line
// contains no [0-9A-Za-z] character.
func lineKey(line string, ignoreCase bool) int {
	for _, r := range line {
		switch {
		case r >= '0' && r <= '9':
			return int(r)
		case r >= 'a' && r <= 'z':
			return int(r)
		case r >= 'A' && r <= 'Z':
			if ignoreCase {
				return int(r) + 32
			}
			return int(r)
		}
	}
	return -1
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
