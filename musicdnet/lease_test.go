package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestControlFileWrittenWhole(t *testing.T) {
	p := filepath.Join(t.TempDir(), "control")
	if err := writeControlFile(p, 41234); err != nil {
		t.Fatal(err)
	}
	b, _ := os.ReadFile(p)
	if string(b) != "41234\n" {
		t.Fatalf("got %q", b)
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(p), ".control.tmp")); !os.IsNotExist(err) {
		t.Fatal("the temporary file is gone once renamed")
	}
}

func TestLeaseHeldByCallsThenGone(t *testing.T) {
	e := &engine{}
	gone := make(chan time.Time, 1)
	start := time.Now()
	go e.holdLease(200*time.Millisecond, func() { gone <- time.Now() })
	for i := 0; i < 6; i++ { // calls keep it for 600 ms
		time.Sleep(100 * time.Millisecond)
		e.lastCall.Store(time.Now().UnixNano())
	}
	select {
	case <-gone:
		t.Fatal("gone while it was being called")
	default:
	}
	at := <-gone
	if d := at.Sub(start); d < 700*time.Millisecond || d > 2*time.Second {
		t.Fatalf("gone %v after start; want soon after the calls stopped", d)
	}
}
