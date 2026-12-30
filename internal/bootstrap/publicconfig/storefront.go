package publicconfigwiring

import (
	"net/http"
	"strings"

	"github.com/dujiao-next/internal/app/container"
	"github.com/dujiao-next/internal/cache"
	"github.com/dujiao-next/internal/constants"
	productdomain "github.com/dujiao-next/internal/modules/catalog/product/domain"
	"github.com/dujiao-next/internal/shared/jsonmap"
	"github.com/dujiao-next/internal/web"
)

// StorefrontMetadata uses the same tenant resolver and public catalog as the API.
// Reseller overrides and hidden-product rules remain exclusively with their own SPA.
func StorefrontMetadata(c *container.Container) web.MetadataReader {
	if c == nil || c.SettingService == nil || c.ProductReadService == nil {
		return nil
	}
	return func(req *http.Request, slug, locale string) *web.PageMetadata {
		ctx := req.Context()
		tenant, err := c.ResellerDomainResolver.ResolveRequest(ctx, req)
		if err != nil || !tenant.IsMain || tenant.Unavailable {
			return nil
		}
		var config map[string]any
		if hit, err := cache.GetJSON(ctx, cache.PublicConfigCacheKey(nil), &config); err != nil || !hit {
			config, err = c.SettingService.GetConfig(nil)
			if err != nil {
				return nil
			}
		}
		return readPageMetadata(config, slug, locale, c.ProductReadService.GetPublicBySlug)
	}
}

func readPageMetadata(config map[string]any, slug, locale string, lookup func(string) (*productdomain.Product, error)) *web.PageMetadata {
	if config[constants.SettingFieldStorefrontTemplate] != constants.StorefrontTemplateUnigift {
		return nil
	}
	brand, _ := config["brand"].(map[string]any)
	seo, _ := config["seo"].(map[string]any)
	site := localizedMetadata(locale, seo["title"], brand["site_name"])
	meta := web.PageMetadata{
		SiteName:    site,
		SiteURL:     localizedMetadata(locale, brand["site_url"]),
		Title:       site,
		Description: localizedMetadata(locale, seo["description"], brand["site_description"]),
		Image:       localizedMetadata(locale, brand["site_logo"], brand["site_icon"]),
	}
	if slug == "" {
		if image := localizedMetadata(locale, seo["default_og_image"]); image != "" {
			meta.Image = image
		} else if site == "MXS Store" && (meta.Image == "" || meta.Image == "/uploads/store/unigift-192.png") {
			meta.Image = "/mxs/store.png"
		}
		return &meta
	}
	product, err := lookup(slug)
	if err != nil || product == nil || !product.IsActive || product.DeletedAt != nil {
		return nil
	}
	meta.Title = localizedMetadata(locale, product.TitleJSON)
	meta.Description = localizedMetadata(locale, product.SeoMetaJSON["description"], product.DescriptionJSON)
	if len(product.Images) > 0 && strings.TrimSpace(product.Images[0]) != "" {
		meta.Image = product.Images[0]
	}
	// Published MXS denominations share one legacy thumbnail. Keep any merchant override.
	if site == "MXS Store" && (len(product.Images) == 0 || product.Images[0] == "" || product.Images[0] == "/uploads/store/apple-gift-card.png") {
		if amount, ok := strings.CutPrefix(slug, "apple-gift-card-us-"); ok {
			switch amount {
			case "5", "10", "20", "50", "100", "200", "500", "1000":
				meta.Image = "/mxs/us-" + amount + ".png"
			}
		}
	}
	return &meta
}

// Prefer a matching translation in any supplied field over a different language.
func localizedMetadata(locale string, fields ...any) string {
	for _, key := range append([]string{locale}, constants.SupportedLocales...) {
		for _, field := range fields {
			var value string
			switch v := field.(type) {
			case string:
				value = v
			case map[string]any:
				value, _ = v[key].(string)
			case jsonmap.JSON:
				value, _ = v[key].(string)
			}
			if trimmed := strings.TrimSpace(value); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}
