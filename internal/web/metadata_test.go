package web

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/gin-gonic/gin"
)

const metadataShell = `<html lang="en"><head><title></title></head><body><div id="app"></div></body></html>`

func metadataRouter(t *testing.T, reader MetadataReader) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	fsys := newUserFS()
	fsys["index.html"] = &fstest.MapFile{Data: []byte(metadataShell)}
	if err := RegisterUserWithMetadata(r, fsys, reader); err != nil {
		t.Fatal(err)
	}
	return r
}

func TestPublicProductMetadata(t *testing.T) {
	const title = `$200 </title><script>not code</script>`
	const description = `美区 "</script><img src=x>" & more`
	r := metadataRouter(t, func(_ *http.Request, slug, locale string) *PageMetadata {
		if slug != "test 卡" || locale != "zh-TW" {
			t.Fatalf("unexpected lookup for %q, locale %q", slug, locale)
		}
		return &PageMetadata{
			Title: title, SiteName: "UniGift", SiteURL: "https://store.example/", Description: description,
			Image: "/uploads/gift card.png?signature=private#token",
		}
	})
	req := httptest.NewRequest(http.MethodGet, "/products/test%20%E5%8D%A1?ref=private", nil)
	req.Host = "untrusted.example"
	req.Header.Set("X-Forwarded-Host", req.Host)
	req.Header.Set("Accept-Language", "zh-HK,en-US;q=0.5")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 || w.Header().Get("Cache-Control") != indexCacheControl || !strings.Contains(w.Header().Get("Vary"), "Accept-Language") {
		t.Fatalf("status %d, headers %v", w.Code, w.Header())
	}
	body := w.Body.String()
	for _, want := range []string{
		`<html lang="zh-TW">`, `<title>$200 &lt;/title&gt;`, ` - UniGift</title>`,
		`<meta data-ug-ssr property="og:type" content="product">`,
		`<meta data-ug-ssr property="og:image" content="https://store.example/uploads/gift%20card.png">`,
		`<meta data-ug-ssr name="twitter:card" content="summary_large_image">`,
		`<link data-ug-ssr rel="canonical" href="https://store.example/products/test%20%E5%8D%A1">`,
		`<div id="app"></div>`,
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing %q in %s", want, body)
		}
	}
	for _, unsafe := range []string{"untrusted.example", "private", "<img ", "<script>", "offers", "InStock", "token"} {
		if strings.Contains(body, unsafe) {
			t.Fatalf("leaked %q in %s", unsafe, body)
		}
	}
	_, rest, ok := strings.Cut(body, `<script data-ug-ssr type="application/ld+json">`)
	if !ok {
		t.Fatal("missing JSON-LD")
	}
	raw, _, _ := strings.Cut(rest, "</script>")
	var data map[string]string
	if err := json.Unmarshal([]byte(raw), &data); err != nil || data["name"] != title || data["description"] != description || data["@type"] != "Product" {
		t.Fatalf("unexpected product data %s, %v", raw, err)
	}
}

func TestPublicMetadataPageScope(t *testing.T) {
	calls := 0
	r := metadataRouter(t, func(_ *http.Request, slug, locale string) *PageMetadata {
		calls++
		if slug != "" {
			return nil
		}
		return &PageMetadata{Title: "Store", SiteURL: "https://shop.example", Image: "javascript:bad()"}
	})
	for _, route := range []string{"/", "/index.html", "/products"} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, route, nil))
		body := w.Body.String()
		if !strings.Contains(body, "<title>Store</title>") || strings.Contains(body, "og:image") || strings.Contains(body, "application/ld+json") {
			t.Fatalf("unexpected metadata at %s: %s", route, body)
		}
	}
	for _, route := range []string{"/guest/orders/123", "/orders/x", "/cart", "/checkout", "/pay", "/me", "/auth/login", "/products/../private", "/products/one/two", "/products/%2E", "/products/", "/products/not-listed"} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, route, nil))
		if w.Body.String() != metadataShell {
			t.Fatalf("metadata leaked to %s: %s", route, w.Body.String())
		}
	}
	for _, route := range []string{"/assets/u.js", "/api/private", "/uploads/absent", "/health/missing"} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, route, nil))
		if strings.Contains(w.Body.String(), "<html") {
			t.Fatalf("unexpected HTML at %s", route)
		}
	}
	if calls != 4 {
		t.Fatalf("expected 3 landing pages and one missing product lookup, got %d", calls)
	}
}

func TestMetadataLimitsURLsToHTTP(t *testing.T) {
	for _, unsafe := range []string{"", "/uploads/card.png", "//bad.example/card.png", "https://", "javascript:alert(1)", "data:text/plain,example", "https://user@store.example/x", `https://store.example/\other`} {
		if got := publicURL(unsafe); got != "" {
			t.Errorf("accepted unsafe URL %q", got)
		}
	}
}
