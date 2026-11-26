// Package timestamp converts between Unix timestamps and formatted dates.
package timestamp

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"

	"mytools/internal/tools"
)

const (
	keyUnit     = "unit"
	keyTimezone = "timezone"
)

type tool struct{}

// New returns the timestamp tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "timestamp",
		Title:       "时间戳格式化",
		Description: "时间戳与日期时间互转，支持秒/毫秒、时区与批量转换",
		Category:    "dev",
		Icon:        "⏱",
		Color:       "blue",
		Implemented: true,
	}
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "now":
		unit := unitSetting(req.Options)
		value := time.Now().Unix()
		if unit == "ms" {
			value = time.Now().UnixMilli()
		}
		return tools.Response{Text: strconv.FormatInt(value, 10)}, nil

	case "timestampToDate":
		value, err := timestampToDateLine(strings.TrimSpace(req.Text), req.Options)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: value}, nil

	case "dateToTimestamp":
		value, err := dateToTimestampLine(strings.TrimSpace(req.Text), req.Options)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: value}, nil

	case "batchTimestampToDate":
		return batchConvert(req.Text, req.Options, timestampToDateLine)

	case "batchDateToTimestamp":
		return batchConvert(req.Text, req.Options, dateToTimestampLine)

	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

func batchConvert(
	text string,
	options map[string]any,
	convert func(string, map[string]any) (string, error),
) (tools.Response, error) {
	lines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	values := make([]string, 0, len(lines))
	for index, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		value, err := convert(line, options)
		if err != nil {
			return tools.Response{}, fmt.Errorf("第 %d 行: %w", index+1, err)
		}
		values = append(values, value)
	}
	return tools.Response{Text: strings.Join(values, "\n")}, nil
}

func timestampToDateLine(text string, options map[string]any) (string, error) {
	value, err := strconv.ParseInt(text, 10, 64)
	if err != nil {
		return "", fmt.Errorf("时间戳无效 %q: %w", text, err)
	}
	location, err := locationSetting(options)
	if err != nil {
		return "", err
	}

	var moment time.Time
	if unitSetting(options) == "ms" {
		moment = time.UnixMilli(value)
	} else {
		moment = time.Unix(value, 0)
	}
	return moment.In(location).Format("2006-01-02 15:04:05"), nil
}

func dateToTimestampLine(text string, options map[string]any) (string, error) {
	location, err := locationSetting(options)
	if err != nil {
		return "", err
	}

	layouts := []string{
		time.RFC3339Nano,
		"2006-01-02 15:04:05.999999999",
		"2006-01-02 15:04:05",
		"2006-01-02 15:04",
		"2006-01-02T15:04:05.999999999",
		"2006-01-02T15:04:05",
		"2006/01/02 15:04:05",
		"2006/01/02 15:04",
	}
	var moment time.Time
	for _, layout := range layouts {
		moment, err = time.ParseInLocation(layout, text, location)
		if err == nil {
			break
		}
	}
	if err != nil {
		return "", fmt.Errorf("日期时间无效 %q", text)
	}

	if unitSetting(options) == "ms" {
		return strconv.FormatInt(moment.UnixMilli(), 10), nil
	}
	return strconv.FormatInt(moment.Unix(), 10), nil
}

func locationSetting(options map[string]any) (*time.Location, error) {
	name := stringSetting(options, keyTimezone, "Asia/Shanghai")
	if name == "Local" {
		return time.Local, nil
	}
	location, err := time.LoadLocation(name)
	if err != nil {
		return nil, fmt.Errorf("未知时区 %q: %w", name, err)
	}
	return location, nil
}

func unitSetting(options map[string]any) string {
	if value, ok := options[keyUnit].(string); ok && value == "ms" {
		return "ms"
	}
	return "s"
}

func stringSetting(options map[string]any, key, fallback string) string {
	if value, ok := options[key].(string); ok && value != "" {
		return value
	}
	return fallback
}
