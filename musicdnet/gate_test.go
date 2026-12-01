package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestGateNoneAskedIsNil(t *testing.T) {
	if g := parseGate(false, "", "", nil); g != nil {
		t.Fatal("no own, paths or mark: no gate (the server's own /serve passes everything, as before)")
	}
	if g := parseGate(false, " , x", "", nil); g != nil {
		t.Fatal("paths that aren't paths don't make a gate")
	}
}

func TestGateCaller(t *testing.T) {
	known := true
	own := []string{"100.101.1.1", "fd7a:115c:a1e0::5"}
	g := parseGate(true, "", "", func() ([]string, bool) { return own, known })
	for ip, want := range map[string]bool{"100.101.1.1": true, "fd7a:115c:a1e0::5": true, "100.101.1.2": false, "192.168.1.5": false, "127.0.0.1": false, "junk": false} {
		if got := g.callerOK(ip); got != want {
			t.Errorf("own known: %s → %v, want %v", ip, got, want)
		}
	}
	known = false
	for ip, want := range map[string]bool{"100.101.1.2": true, "fd7a:115c:a1e0::9": true, "192.168.1.5": false, "127.0.0.1": false, "100.128.0.1": false} {
		if got := g.callerOK(ip); got != want {
			t.Errorf("own not known yet: %s → %v, want %v (Tailscale's ranges only)", ip, got, want)
		}
	}
}

func TestGatePaths(t *testing.T) {
	g := parseGate(false, "/api/,/mallard/,/shelf", "", nil)
	cases := []struct {
		p, raw string
		want   bool
	}{
		{"/api/status", "", true},
		{"/mallard/", "", true},
		{"/mallard", "", true},
		{"/shelf", "", true},
		{"/shelf.js", "", true},
		{"/jsonrpc.js", "", false},
		{"/settings/index.html", "", false},
		{"/", "", false},
		{"/api/../settings/index.html", "", false},
		{"/api/./x", "", false},
		{"/api//x", "", false},
		{"/api/x/../settings", "/api/x%2F..%2Fsettings", false}, // as Go hands it over: decoded, with the raw path
		{"/api/a/b", "/api/a%2Fb", false},
		{"/api/a\\b", "/api/a%5Cb", false},
		{"/api/a/b", "/api/a%2fb", false},
		{"/api/x/./y", "/api/x/%2E/y", false},
		{"/api/x\x00", "/api/x%00", false},
		// a player's id, its colons encoded as every app sends them (the owner's Audio Devices page, 1 Dec: 403 away)
		{"/api/lms/player/02:6d:0c:68:02:9a/settings", "/api/lms/player/02%3A6d%3A0c%3A68%3A02%3A9a/settings", true},
		{"/mallard/api/lms/player/02:6d:0c:68:02:9a/mode", "/mallard/api/lms/player/02%3a6d%3a0c%3a68%3a02%3a9a/mode", true},
		{"/api/albums/Björk", "/api/albums/Bj%C3%B6rk", true},
		{"/api/a\\..\\b", "", false},
		{"/cometd", "", false},
	}
	for _, c := range cases {
		if got := g.pathOK(c.p, c.raw); got != c.want {
			t.Errorf("%q → %v, want %v", c.p, got, c.want)
		}
	}
}

func TestGateRawPrefix(t *testing.T) {
	g := parseGate(false, "/api/,/imageproxy/*", "", nil)
	cases := []struct {
		p, raw string
		want   bool
	}{
		{"/imageproxy/https://x/image.jpg", "/imageproxy/https%3A%2F%2Fx/image.jpg", true},
		{"/imageproxy/a/../../settings", "/imageproxy/a/../../settings", false},
		{"/imageproxy/a/b", "/imageproxy/a%00/b", false},
		{"/api/x/../y", "/api/x%2F..%2Fy", false},
		{"/imageproxyx", "", false},
	}
	for _, c := range cases {
		if got := g.pathOK(c.p, c.raw); got != c.want {
			t.Errorf("%q (%q) → %v, want %v", c.p, c.raw, got, c.want)
		}
	}
}

func TestGateWrapMarksAndRefuses(t *testing.T) {
	var seen http.Header
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { seen = r.Header.Clone() })
	g := parseGate(true, "/api/", "s3cret", func() ([]string, bool) { return []string{"100.101.1.1"}, true })
	h := g.wrap(next)

	r := httptest.NewRequest("GET", "/api/status", nil)
	r.RemoteAddr = "100.101.1.1:5555"
	r.Header.Set(viaHeader, "forged")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 200 || seen.Values(viaHeader)[0] != "s3cret" || len(seen.Values(viaHeader)) != 1 {
		t.Fatalf("let in: the caller's copy dropped, the engine's mark set: %d %v", w.Code, seen)
	}

	for _, c := range []struct{ addr, path string }{{"100.101.1.2:1", "/api/status"}, {"100.101.1.1:1", "/jsonrpc.js"}} {
		seen = nil
		r := httptest.NewRequest("GET", c.path, nil)
		r.RemoteAddr = c.addr
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 403 || seen != nil {
			t.Errorf("%s %s: want 403 and nothing passed on, got %d", c.addr, c.path, w.Code)
		}
	}
}

func TestOwnCacheReadsAtMostEvery(t *testing.T) {
	reads := 0
	c := &ownCache{every: time.Hour, read: func() ([]string, bool) { reads++; return []string{"100.1.1.1"}, true }}
	c.get()
	c.get()
	if ips, ok := c.get(); reads != 1 || !ok || ips[0] != "100.1.1.1" {
		t.Fatalf("read once an hour: %d reads", reads)
	}
	failing := &ownCache{every: 0, read: func() ([]string, bool) { return nil, false }}
	if _, ok := failing.get(); ok {
		t.Fatal("a status that can't be read: not known")
	}
}

func TestGateDropsForgedMarkEvenWithoutOne(t *testing.T) {
	var seen http.Header
	g := parseGate(false, "/api/", "", nil)
	r := httptest.NewRequest("GET", "/api/status", nil)
	r.RemoteAddr = "100.101.1.1:1"
	r.Header.Set(viaHeader, "forged")
	g.wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { seen = r.Header.Clone() })).ServeHTTP(httptest.NewRecorder(), r)
	if seen == nil || seen.Get(viaHeader) != "" {
		t.Fatalf("a caller's own %s never passes the gate: %v", viaHeader, seen)
	}
}
