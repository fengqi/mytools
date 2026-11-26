package main

import (
	"context"
	"maps"

	"mytools/internal/tools"
)

// Toolbox is callable from the frontend: `mygo generate` turns its methods
// into typed TypeScript functions in src/mygo.ts.
type Toolbox struct {
	store          *Store
	onStateChanged func()
}

// ListCategories returns all tool groups in navigation order.
func (b *Toolbox) ListCategories() []Category {
	return listCategories()
}

// ListTools returns every tool in the catalog.
func (b *Toolbox) ListTools() []Tool {
	return listTools()
}

// GetState returns favorites and usage counts.
func (b *Toolbox) GetState() State {
	return b.store.Snapshot()
}

// SetFavorites replaces the favorites with the given tool IDs.
func (b *Toolbox) SetFavorites(ids []string) State {
	state := b.store.SetFavorites(ids)
	b.changed()
	return state
}

// RecordUse counts one use of a tool and returns the updated state.
func (b *Toolbox) RecordUse(id string) State {
	state := b.store.RecordUse(id)
	b.changed()
	return state
}

// GetSettings returns a tool's settings with defaults filled in.
func (b *Toolbox) GetSettings(id string) map[string]any {
	return mergeSettings(tools.Defaults(id), b.store.GetSettings(id))
}

// SetSettings persists a tool's settings and returns the merged result.
func (b *Toolbox) SetSettings(id string, values map[string]any) map[string]any {
	merged := mergeSettings(b.GetSettings(id), values)
	return b.store.SetSettings(id, merged)
}

// RunTool dispatches a request to the tool registered under id.
func (b *Toolbox) RunTool(id string, req tools.Request) (tools.Response, error) {
	if req.Options == nil {
		req.Options = map[string]any{}
	}
	for key, value := range b.GetSettings(id) {
		if _, exists := req.Options[key]; !exists {
			req.Options[key] = value
		}
	}
	return tools.Invoke(context.Background(), id, req)
}

func mergeSettings(base, override map[string]any) map[string]any {
	out := make(map[string]any, len(base)+len(override))
	maps.Copy(out, base)
	maps.Copy(out, override)
	return out
}

func (b *Toolbox) changed() {
	if b.onStateChanged != nil {
		b.onStateChanged()
	}
}
