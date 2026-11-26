package main

import (
	"sort"

	"mytools/internal/tools"
)

// Category is a tool group shown in the left navigation.
type Category struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Icon string `json:"icon"`
}

// Tool is an entry in the tool catalog.
type Tool struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Category    string `json:"category"`
	Icon        string `json:"icon"`
	Color       string `json:"color"`
	Implemented bool   `json:"implemented"`
}

var catalogCategories = []Category{
	{ID: "dev", Name: "开发工具", Icon: "⌘"},
	{ID: "text", Name: "文本处理", Icon: "文"},
	{ID: "encode", Name: "编码转换", Icon: "⇄"},
	{ID: "daily", Name: "日常工具", Icon: "工"},
}

func listCategories() []Category {
	return append([]Category(nil), catalogCategories...)
}

func toolFromMeta(meta tools.Meta) Tool {
	return Tool{
		ID:          meta.ID,
		Title:       meta.Title,
		Description: meta.Description,
		Category:    meta.Category,
		Icon:        meta.Icon,
		Color:       meta.Color,
		Implemented: meta.Implemented,
	}
}

func categoryIndex(id string) int {
	for index, category := range catalogCategories {
		if category.ID == id {
			return index
		}
	}
	return len(catalogCategories)
}

// listTools returns every tool registered from its own package. Order follows
// the navigation categories, then registration order inside each category.
func listTools() []Tool {
	registered := tools.List()
	result := make([]Tool, 0, len(registered))
	for _, meta := range registered {
		result = append(result, toolFromMeta(meta))
	}
	sort.SliceStable(result, func(i, j int) bool {
		return categoryIndex(result[i].Category) < categoryIndex(result[j].Category)
	})
	return result
}

func knownTool(id string) bool {
	for _, meta := range tools.List() {
		if meta.ID == id {
			return true
		}
	}
	return false
}

// topCombined puts favorites first, then fills up with the most used tools.
// The result is deduplicated by ID and capped at limit entries.
func topCombined(state State, limit int) []Tool {
	if limit < 0 {
		limit = 0
	}
	all := listTools()
	byID := make(map[string]Tool, len(all))
	for _, tool := range all {
		byID[tool.ID] = tool
	}

	result := make([]Tool, 0, limit)
	seen := make(map[string]bool, limit)
	for _, id := range state.Favorites {
		tool, ok := byID[id]
		if !ok || seen[id] {
			continue
		}
		seen[id] = true
		result = append(result, tool)
		if len(result) >= limit {
			return result
		}
	}

	rest := make([]Tool, 0, len(all))
	for _, tool := range all {
		if !seen[tool.ID] && state.Usage[tool.ID] > 0 {
			rest = append(rest, tool)
		}
	}
	sort.Slice(rest, func(i, j int) bool {
		a, b := state.Usage[rest[i].ID], state.Usage[rest[j].ID]
		if a != b {
			return a > b
		}
		return rest[i].ID < rest[j].ID
	})
	for _, tool := range rest {
		result = append(result, tool)
		if len(result) >= limit {
			break
		}
	}
	return result
}
