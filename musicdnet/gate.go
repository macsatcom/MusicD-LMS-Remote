// The tailnet's way in, gated by the engine itself (bug-list item 70, Step 79: the plugin in Lyrion serves the app
// to the tailnet). Behind the gate is Lyrion — a whole web interface, its settings and its JSON-RPC — so the engine
// lets through only what the app is (owner rule: the tailnet reaches the app ONLY, and only from the owner's own
// nodes), whatever the listener behind it does:
//   - own: only a caller among the owner's own nodes (own_ips); until the engine knows them, only Tailscale's ranges;
//   - paths: only a request whose path starts with one of these, written plainly (no "..", no encoded slashes); an
//     entry ending "*" is judged by its RAW path, an encoded address inside being its own (Lyrion's /imageproxy/);
//   - mark: the request leaves with X-Mallard-Via set to this value, any copy the caller sent dropped first — so
//     the listener can tell a request the engine let in from anything else on the machine.
//
// With none of them (the server's own /serve) the engine passes everything on, as before.
package main

import (
	"net"
	"net/http"
	"net/netip"
	"path"
	"strings"
	"sync"
	"time"
)

// The header the engine stamps on what it lets in (and strips from what arrives).
const viaHeader = "X-Mallard-Via"

var tailnetRanges = []netip.Prefix{netip.MustParsePrefix("100.64.0.0/10"), netip.MustParsePrefix("fd7a:115c:a1e0::/48")}

type gate struct {
	own   bool
	paths []string
	raw   []string // prefixes judged by their RAW path: an encoded address inside is theirs (Lyrion's /imageproxy/)
	mark  string
	ips   func() ([]string, bool) // the owner's own nodes now, and whether they are known
}

// parseGate reads /serve's own=1, paths=a,b and mark=v; nil when none is asked for.
func parseGate(own bool, paths, mark string, ips func() ([]string, bool)) *gate {
	g := &gate{own: own, mark: mark, ips: ips}
	for _, p := range strings.Split(paths, ",") {
		p = strings.TrimSpace(p)
		if strings.HasPrefix(p, "/") && strings.HasSuffix(p, "*") {
			g.raw = append(g.raw, strings.TrimSuffix(p, "*"))
		} else if strings.HasPrefix(p, "/") {
			g.paths = append(g.paths, p)
		}
	}
	if !g.own && len(g.paths) == 0 && len(g.raw) == 0 && g.mark == "" {
		return nil
	}
	return g
}

// plainPath: a path with nothing in it that could walk elsewhere once decoded or cleaned behind the gate.
func plainPath(p, raw string) bool {
	if !strings.HasPrefix(p, "/") || strings.ContainsAny(p, "\\\x00") {
		return false
	}
	// Encoded characters are judged as Listener.pm (the plugin's own wall) judges them: an encoded slash, backslash, dot or
	// NUL could walk elsewhere once decoded behind the gate; any other (a player id's colons, %3A, as every app sends
	// them; a name's letters) is only a character, and the decoded path is judged below.
	if raw != "" && raw != p {
		l := strings.ToLower(raw)
		if strings.Contains(l, "%2f") || strings.Contains(l, "%5c") || strings.Contains(l, "%2e") || strings.Contains(l, "%00") {
			return false
		}
	}
	c := path.Clean(p)
	return c == p || c+"/" == p
}

// callerOK: [ip] is one of the owner's own nodes — or, while those aren't known yet, at least a tailnet address.
func (g *gate) callerOK(ip string) bool {
	if !g.own {
		return true
	}
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return false
	}
	a = a.Unmap()
	if own, known := g.ips(); known {
		for _, o := range own {
			if b, err := netip.ParseAddr(o); err == nil && b.Unmap() == a {
				return true
			}
		}
		return false
	}
	for _, r := range tailnetRanges {
		if r.Contains(a) {
			return true
		}
	}
	return false
}

func (g *gate) pathOK(p, raw string) bool {
	if len(g.paths) == 0 && len(g.raw) == 0 {
		return true
	}
	esc := raw
	if esc == "" {
		esc = p
	}
	for _, pre := range g.raw { // judged as sent: no literal "..", "//", backslash or NUL in the raw path
		if strings.HasPrefix(esc, pre) && plainPath(esc, "") && !strings.Contains(strings.ToLower(esc), "%00") {
			return true
		}
	}
	if !plainPath(p, raw) {
		return false
	}
	for _, pre := range g.paths {
		if strings.HasPrefix(p, pre) || p+"/" == pre {
			return true
		}
	}
	return false
}

// wrap puts the gate in front of [next].
func (g *gate) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil || !g.callerOK(host) || !g.pathOK(r.URL.Path, r.URL.RawPath) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		r.Header.Del(viaHeader)
		if g.mark != "" {
			r.Header.Set(viaHeader, g.mark)
		}
		next.ServeHTTP(w, r)
	})
}

// ownCache: the owner's own nodes, read from the engine's status at most every [every].
type ownCache struct {
	mu    sync.Mutex
	at    time.Time
	ips   []string
	known bool
	every time.Duration
	read  func() ([]string, bool)
}

func (c *ownCache) get() ([]string, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if time.Since(c.at) >= c.every {
		if ips, ok := c.read(); ok {
			c.ips, c.known = ips, true
		}
		c.at = time.Now()
	}
	return c.ips, c.known
}
