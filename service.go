package main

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

func (b *Toolbox) changed() {
	if b.onStateChanged != nil {
		b.onStateChanged()
	}
}
