package main

import (
	"encoding/json"
	"log"
	"maps"
	"os"
	"path/filepath"
	"sync"

	"github.com/egoist/mygo"
)

// State is the persisted user data: manually picked favorites and how many
// times each tool has been opened.
type State struct {
	Favorites []string       `json:"favorites"`
	Usage     map[string]int `json:"usage"`
}

func emptyState() State {
	return State{Favorites: []string{}, Usage: map[string]int{}}
}

func snapshotState(st State) State {
	favorites := append([]string{}, st.Favorites...)
	usage := maps.Clone(st.Usage)
	if usage == nil {
		usage = map[string]int{}
	}
	return State{Favorites: favorites, Usage: usage}
}

// Store keeps favorites and usage counts in one JSON file in the app data
// directory. It loads lazily so `mygo generate` has no file IO side effects.
type Store struct {
	mu     sync.RWMutex
	state  State
	path   string
	loaded bool
}

func NewStore() *Store {
	return &Store{state: emptyState()}
}

func (s *Store) load() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.loaded {
		return
	}
	s.loaded = true

	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		log.Printf("state: user data dir: %v", err)
		return
	}
	s.path = filepath.Join(dir, "tools-state.json")

	data, err := os.ReadFile(s.path)
	if os.IsNotExist(err) {
		return
	}
	if err != nil {
		log.Printf("state: read: %v", err)
		return
	}
	st := emptyState()
	if err := json.Unmarshal(data, &st); err != nil {
		log.Printf("state: parse: %v", err)
		return
	}
	if st.Favorites == nil {
		st.Favorites = []string{}
	}
	if st.Usage == nil {
		st.Usage = map[string]int{}
	}
	s.state = st
}

func (s *Store) write(st State) error {
	data, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	if s.path == "" {
		return nil // no data dir yet: keep working in memory
	}
	return os.WriteFile(s.path, data, 0o600)
}

// Snapshot returns a copy safe to hand to JSON encoding and to other goroutines.
func (s *Store) Snapshot() State {
	s.load()
	s.mu.RLock()
	defer s.mu.RUnlock()
	return snapshotState(s.state)
}

func cleanFavorites(ids []string) []string {
	out := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		if !knownTool(id) || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}

func (s *Store) SetFavorites(ids []string) State {
	s.load()
	s.mu.Lock()
	defer s.mu.Unlock()
	next := snapshotState(s.state)
	next.Favorites = cleanFavorites(ids)
	if err := s.write(next); err != nil {
		log.Printf("state: save favorites: %v", err)
	}
	s.state = next
	return snapshotState(next)
}

func (s *Store) RecordUse(id string) State {
	if !knownTool(id) {
		return s.Snapshot()
	}
	s.load()
	s.mu.Lock()
	defer s.mu.Unlock()
	next := snapshotState(s.state)
	next.Usage[id]++
	if err := s.write(next); err != nil {
		log.Printf("state: save usage: %v", err)
	}
	s.state = next
	return snapshotState(next)
}
