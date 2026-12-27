package web

import (
	"bytes"
	"html/template"
	"net/http"
	"net/url"
	"strings"
	"unicode"

	"github.com/dujiao-next/internal/i18n"
	"github.com/gin-gonic/gin"
)

// MetadataReader returns nil to keep the original SPA shell, including on lookup errors.
// An empty slug denotes the storefront or catalog landing page.
type MetadataReader func(req *http.Request, slug, locale string) *PageMetadata

// PageMetadata is an allowlist. Never serialize settings or product records into the HTML.
type PageMetadata struct {
	SiteName, SiteURL, Title, Description, Image string
}

// Vue removes the bootstrap-only tags before Unhead takes over on client navigation.
// html/template applies contextual escaping, including JSON serialization for JSON-LD.
var storefrontHead = template.Must(template.New("storefront").Parse(`<title>{{.Title}}</title>
<meta data-ug-ssr property="og:type" content="{{.Type}}">
<meta data-ug-ssr property="og:title" content="{{.Title}}">
<meta data-ug-ssr name="twitter:title" content="{{.Title}}">
{{if .SiteName}}<meta data-ug-ssr property="og:site_name" content="{{.SiteName}}">{{end}}
{{if .Description}}<meta data-ug-ssr name="description" content="{{.Description}}">
<meta data-ug-ssr property="og:description" content="{{.Description}}">
<meta data-ug-ssr name="twitter:description" content="{{.Description}}">{{end}}
{{if .Canonical}}<link data-ug-ssr rel="canonical" href="{{.Canonical}}">
<meta data-ug-ssr property="og:url" content="{{.Canonical}}">{{end}}
{{if .Image}}<meta data-ug-ssr property="og:image" content="{{.Image}}">
<meta data-ug-ssr name="twitter:image" content="{{.Image}}">{{end}}
<meta data-ug-ssr name="twitter:card" content="{{if .Image}}summary_large_image{{else}}summary{{end}}">
{{if .Product}}<script data-ug-ssr type="application/ld+json">{{.Product}}</script>{{end}}`))

func storefrontIndex(c *gin.Context, shell []byte, read MetadataReader) []byte {
	r := c.Request
	if read == nil || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
		return shell
	}
	page := r.URL.Path
	slug := ""
	switch page {
	case "/", "/index.html":
		page = "/"
	case "/products":
	default:
		var ok bool
		slug, ok = strings.CutPrefix(page, "/products/")
		if !ok || slug == "" || slug == "." || slug == ".." || len(slug) > 512 ||
			strings.ContainsAny(slug, `/\`) || strings.IndexFunc(slug, unicode.IsControl) >= 0 {
			return shell
		}
		page = "/products/" + url.PathEscape(slug)
	}
	locale := i18n.ResolveLocale(c)
	meta := read(r, slug, locale)
	if meta == nil || meta.Title == "" {
		return shell
	}
	data := struct {
		PageMetadata
		Type, Canonical string
		Product         map[string]string
	}{PageMetadata: *meta, Type: "website"}
	// Never use Host, forwarding headers or the request query as a public URL.
	base := strings.TrimRight(publicURL(meta.SiteURL), "/")
	if base != "" {
		data.Canonical = base + page
	}
	image := strings.TrimSpace(meta.Image)
	if image != "" && !strings.HasPrefix(image, "//") && !strings.Contains(image, ":") && base != "" {
		image = base + "/" + strings.TrimLeft(image, "/")
	}
	data.Image = publicURL(image)
	if slug != "" {
		data.Type = "product"
		if meta.SiteName != "" && meta.Title != meta.SiteName {
			data.Title += " - " + meta.SiteName
		}
		// Offers are assembled by the client after pricing and stock have been resolved.
		data.Product = map[string]string{"@context": "https://schema.org", "@type": "Product", "name": meta.Title}
		for k, v := range map[string]string{"description": meta.Description, "image": data.Image, "url": data.Canonical} {
			if v != "" {
				data.Product[k] = v
			}
		}
	}
	var head bytes.Buffer
	if err := storefrontHead.Execute(&head, data); err != nil {
		return shell
	}
	c.Writer.Header().Add("Vary", "Accept-Language, X-Lang")
	body := bytes.Replace(shell, []byte("<title></title>"), head.Bytes(), 1)
	return bytes.Replace(body, []byte(`<html lang="en">`), []byte(`<html lang="`+locale+`">`), 1)
}

func publicURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" || u.User != nil || strings.Contains(raw, `\`) {
		return ""
	}
	u.RawQuery, u.ForceQuery, u.Fragment = "", false, ""
	return u.String()
}
