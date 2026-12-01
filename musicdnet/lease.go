// Run by Lyrion's plugin (bug-list item 70, Step 79): the plugin can't read the engine's output or hold its stdin
// open on every platform Lyrion runs on (Windows' pipes aren't selectable in Lyrion's loop), so the engine writes its
// control port to a file and goes when the plugin stops calling it.
package main

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

// writeControlFile: the port, written whole (a temporary file renamed), so a reader never sees half of it.
func writeControlFile(path string, port int) error {
	tmp := filepath.Join(filepath.Dir(path), "."+filepath.Base(path)+".tmp")
	if err := os.WriteFile(tmp, []byte(strconv.Itoa(port)+"\n"), 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// holdLease calls [gone] once no control call has come for [lease] (the first counted from now).
func (e *engine) holdLease(lease time.Duration, gone func()) {
	e.lastCall.CompareAndSwap(0, time.Now().UnixNano())
	tick := lease / 4
	if tick > 5*time.Second {
		tick = 5 * time.Second
	}
	for {
		time.Sleep(tick)
		if time.Since(time.Unix(0, e.lastCall.Load())) > lease {
			gone()
			return
		}
	}
}

// ownNow: the owner's own nodes, from Tailscale's status now (gate.go); false when it can't say.
func (e *engine) ownNow() ([]string, bool) {
	e.mu.Lock()
	ts := e.ts
	e.mu.Unlock()
	if ts == nil {
		return nil, false
	}
	lc, err := ts.LocalClient()
	if err != nil {
		return nil, false
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	st, err := lc.Status(ctx)
	if err != nil || st.Self == nil {
		return nil, false
	}
	return ownIPs(st), true
}
