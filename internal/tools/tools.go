// Package tools defines the contract that every small tool implements and
// keeps the registry used by the app's IPC layer.
package tools

import (
	"context"
	"fmt"
	"maps"
	"sync"
)

// Meta is the catalog information shown in the UI.
type Meta struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Category    string `json:"category"`
	Icon        string `json:"icon"`
	Color       string `json:"color"`
	Implemented bool   `json:"implemented"`
}

// Request is the generic input for a tool. Action and Options are
// interpreted by each tool; Text covers the common text-in/text-out case.
type Request struct {
	Action  string         `json:"action"`
	Text    string         `json:"text"`
	Options map[string]any `json:"options,omitempty"`
}

// Response is the generic output of a tool.
type Response struct {
	Text string `json:"text"`
}

// Tool is implemented by every real tool package.
type Tool interface {
	Meta() Meta
	Run(ctx context.Context, req Request) (Response, error)
}

// SettingsProvider is implemented by tools that expose persisted settings.
type SettingsProvider interface {
	DefaultSettings() map[string]any
}

var (
	mu         sync.RWMutex
	registered []Tool
	byID       = make(map[string]Tool)
)

// Register adds a tool to the registry. Tool packages call it from init.
func Register(tool Tool) {
	meta := tool.Meta()
	if meta.ID == "" {
		panic("tools: empty tool id")
	}
	mu.Lock()
	defer mu.Unlock()
	if _, exists := byID[meta.ID]; exists {
		panic(fmt.Sprintf("tools: duplicate id %q", meta.ID))
	}
	byID[meta.ID] = tool
	registered = append(registered, tool)
}

// List returns metadata in registration order.
func List() []Meta {
	mu.RLock()
	defer mu.RUnlock()
	out := make([]Meta, 0, len(registered))
	for _, tool := range registered {
		out = append(out, tool.Meta())
	}
	return out
}

// Defaults returns the default settings of a tool.
func Defaults(id string) map[string]any {
	mu.RLock()
	tool, ok := byID[id]
	mu.RUnlock()
	if !ok {
		return map[string]any{}
	}
	provider, ok := tool.(SettingsProvider)
	if !ok {
		return map[string]any{}
	}
	return maps.Clone(provider.DefaultSettings())
}

// Invoke runs the tool registered under id.
func Invoke(ctx context.Context, id string, req Request) (Response, error) {
	mu.RLock()
	tool, ok := byID[id]
	mu.RUnlock()
	if !ok {
		return Response{}, fmt.Errorf("unknown tool %q", id)
	}
	return tool.Run(ctx, req)
}
