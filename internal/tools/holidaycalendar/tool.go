// Package holidaycalendar serves the Chinese statutory holiday dataset used
// by the holiday calendar tool. Data comes from the holiday-cn project
// (https://github.com/NateScarlet/holiday-cn), one JSON file per year.
package holidaycalendar

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/egoist/mygo"

	"mytools/internal/tools"
)

type tool struct{}

// New returns the holiday calendar tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "holiday-calendar",
		Title:       "节假日日历",
		Description: "带农历、节气、节日的月历，法定放假/调休安排来自 holiday-cn 开源数据",
		Category:    "daily",
		Icon:        "📅",
		Color:       "green",
		Implemented: true,
	}
}

func (tool) Run(ctx context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "holidays":
		return holidays(ctx, req.Options)
	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

// holidayDay mirrors one entry of the holiday-cn dataset.
type holidayDay struct {
	Name     string `json:"name"`
	Date     string `json:"date"`
	IsOffDay bool   `json:"isOffDay"`
}

// holidayYear mirrors one year file of the holiday-cn dataset.
type holidayYear struct {
	Year int          `json:"year"`
	Days []holidayDay `json:"days"`
}

type holidaysOutput struct {
	Year int          `json:"year"`
	Days []holidayDay `json:"days"`
}

// holidaysURL is the per-year dataset location, formatted with the year.
const holidaysURL = "https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/%d.json"

var (
	cacheMu sync.Mutex
	cache   = map[int][]holidayDay{}
)

var httpClient = &http.Client{Timeout: 15 * time.Second}

func holidays(ctx context.Context, options map[string]any) (tools.Response, error) {
	year, err := yearFromOptions(options)
	if err != nil {
		return tools.Response{}, err
	}

	days, err := yearDays(ctx, year)
	if err != nil {
		return tools.Response{}, err
	}

	data, err := json.Marshal(holidaysOutput{Year: year, Days: days})
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(data)}, nil
}

func yearFromOptions(options map[string]any) (int, error) {
	value, ok := options["year"]
	if !ok {
		return 0, fmt.Errorf("缺少 year 参数")
	}
	number, ok := value.(float64)
	if !ok {
		return 0, fmt.Errorf("year 参数必须是数字")
	}
	year := int(number)
	if year < 1900 || year > 2200 {
		return 0, fmt.Errorf("year 参数超出支持范围: %d", year)
	}
	return year, nil
}

// yearDays returns the holiday entries of a year. Lookup order: memory
// cache → file cache (holiday-cn data of a published year never changes) →
// network, then the file cache is written. A missing/wrong data dir only
// disables the file cache, never the tool itself.
func yearDays(ctx context.Context, year int) ([]holidayDay, error) {
	cacheMu.Lock()
	days, ok := cache[year]
	cacheMu.Unlock()
	if ok {
		return days, nil
	}

	filePath, fileErr := cacheFilePath(year)
	if fileErr == nil {
		if data, err := os.ReadFile(filePath); err == nil {
			if parsed, err := parseHolidayYear(year, data); err == nil {
				cacheMu.Lock()
				cache[year] = parsed.Days
				cacheMu.Unlock()
				return parsed.Days, nil
			}
		}
	}

	parsed, err := fetchYear(ctx, year)
	if err != nil {
		return nil, err
	}

	cacheMu.Lock()
	cache[year] = parsed.Days
	cacheMu.Unlock()

	if fileErr == nil {
		// Best effort: a failed write only costs one refetch next launch.
		if data, err := json.Marshal(parsed); err == nil {
			_ = os.WriteFile(filePath, data, 0o600)
		}
	}
	return parsed.Days, nil
}

// cacheFilePath returns the file-cache location of one year's dataset.
func cacheFilePath(year int) (string, error) {
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return "", fmt.Errorf("获取用户数据目录失败: %w", err)
	}
	return filepath.Join(dir, fmt.Sprintf("holiday-cn-%d.json", year)), nil
}

func fetchYear(ctx context.Context, year int) (holidayYear, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf(holidaysURL, year), nil)
	if err != nil {
		return holidayYear{}, err
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return holidayYear{}, fmt.Errorf("下载假日数据失败: %w", err)
	}
	defer resp.Body.Close()

	switch {
	case resp.StatusCode == http.StatusNotFound:
		return holidayYear{}, fmt.Errorf("未找到 %d 年的假日数据（可能尚未发布）", year)
	case resp.StatusCode != http.StatusOK:
		return holidayYear{}, fmt.Errorf("下载假日数据失败: HTTP %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return holidayYear{}, fmt.Errorf("读取假日数据失败: %w", err)
	}

	parsed, err := parseHolidayYear(year, body)
	if err != nil {
		return holidayYear{}, err
	}
	return parsed, nil
}

// parseHolidayYear validates the dataset shape: matching year and
// well-formed ISO dates.
func parseHolidayYear(year int, data []byte) (holidayYear, error) {
	var parsed holidayYear
	if err := json.Unmarshal(data, &parsed); err != nil {
		return holidayYear{}, fmt.Errorf("解析假日数据失败: %w", err)
	}
	if parsed.Year != year {
		return holidayYear{}, fmt.Errorf("假日数据年份不匹配: 请求 %d，返回 %d", year, parsed.Year)
	}
	for _, day := range parsed.Days {
		if day.Name == "" {
			return holidayYear{}, fmt.Errorf("假日数据包含空名称条目: %s", day.Date)
		}
		if _, err := time.Parse("2006-01-02", day.Date); err != nil {
			return holidayYear{}, fmt.Errorf("假日数据日期格式错误: %s", day.Date)
		}
	}
	return parsed, nil
}
