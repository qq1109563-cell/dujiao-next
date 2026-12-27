package publicconfigwiring

import (
	"errors"
	"testing"
	"time"

	"github.com/dujiao-next/internal/constants"
	productdomain "github.com/dujiao-next/internal/modules/catalog/product/domain"
	"github.com/dujiao-next/internal/shared/jsonmap"
)

func TestUnigiftMetadataUsesPublicFieldsInVisitorLanguage(t *testing.T) {
	cfg := map[string]any{
		"storefront_template": "unigift",
		"brand":               map[string]any{"site_name": "环球礼品卡", "site_url": "https://shop.example", "site_logo": "/logo.png"},
		"seo":                 map[string]any{"title": map[string]any{"en-US": "UniGift"}, "description": map[string]any{"en-US": "Digital gifts"}},
	}
	home := readPageMetadata(cfg, "", constants.LocaleEnUS, nil)
	if home == nil || home.Title != "UniGift" || home.Description != "Digital gifts" || home.SiteURL != "https://shop.example" || home.Image != "/logo.png" {
		t.Fatalf("unexpected homepage metadata: %#v", home)
	}
	lookup := func(slug string) (*productdomain.Product, error) {
		if slug != "us-card" {
			t.Fatalf("wrong product %q", slug)
		}
		return &productdomain.Product{
			IsActive:         true,
			TitleJSON:        jsonmap.JSON{"zh-CN": "礼品卡", "en-US": " Gift card "},
			SeoMetaJSON:      jsonmap.JSON{"description": map[string]any{"zh-CN": "公开说明"}},
			DescriptionJSON:  jsonmap.JSON{"en-US": "US accounts only"},
			InstructionsJSON: jsonmap.JSON{"en-US": "post-purchase only"},
			Images:           []string{"/uploads/card.png"},
		}, nil
	}
	product := readPageMetadata(cfg, "us-card", constants.LocaleEnUS, lookup)
	if product == nil || product.Title != "Gift card" || product.Description != "US accounts only" || product.SiteName != "UniGift" || product.Image != "/uploads/card.png" {
		t.Fatalf("unexpected product metadata: %#v", product)
	}
	zh := readPageMetadata(cfg, "us-card", constants.LocaleZhCN, lookup)
	if zh == nil || zh.SiteName != "环球礼品卡" || zh.Description != "公开说明" || zh.Title != "礼品卡" {
		t.Fatalf("unexpected localized metadata: %#v", zh)
	}
}

func TestUnigiftMetadataStopsOnUnpublishedProductOrOtherTemplate(t *testing.T) {
	cfg := map[string]any{}
	for _, theme := range []string{"classic", "vault", "atelier", "missing"} {
		cfg["storefront_template"] = theme
		if got := readPageMetadata(cfg, "sample", constants.LocaleZhCN, nil); got != nil {
			t.Errorf("unexpected metadata for %s", theme)
		}
	}
	cfg["storefront_template"] = "unigift"
	now := time.Now()
	for _, product := range []*productdomain.Product{nil, {IsActive: false}, {IsActive: true, DeletedAt: &now}} {
		lookup := func(string) (*productdomain.Product, error) { return product, nil }
		if got := readPageMetadata(cfg, "sample", constants.LocaleZhCN, lookup); got != nil {
			t.Errorf("unexpected hidden product: %#v", got)
		}
	}
	lookup := func(string) (*productdomain.Product, error) { return nil, errors.New("lookup unavailable") }
	if got := readPageMetadata(cfg, "sample", constants.LocaleZhCN, lookup); got != nil {
		t.Errorf("unexpected failed product: %#v", got)
	}
}
