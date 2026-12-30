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

func TestMXSPreviewUsesPublishedCardAndPreservesMerchantOverrides(t *testing.T) {
	brand := map[string]any{"site_name": "MXS Store", "site_logo": "/uploads/store/unigift-192.png"}
	config := map[string]any{"storefront_template": "unigift", "brand": brand}
	if got := readPageMetadata(config, "", constants.LocaleZhCN, nil); got.Image != "/mxs/store.png" {
		t.Fatal(got.Image)
	}
	config["seo"] = map[string]any{"default_og_image": "/custom-home.png"}
	if got := readPageMetadata(config, "", constants.LocaleZhCN, nil); got.Image != "/custom-home.png" {
		t.Fatal(got.Image)
	}
	card := &productdomain.Product{IsActive: true}
	card.Images = append(card.Images, "/uploads/store/apple-gift-card.png")
	lookup := func(string) (*productdomain.Product, error) { return card, nil }
	for _, value := range []string{"5", "10", "20", "50", "100", "200", "500", "1000"} {
		if got := readPageMetadata(config, "apple-gift-card-us-"+value, constants.LocaleEnUS, lookup); got.Image != "/mxs/us-"+value+".png" {
			t.Fatal(got.Image)
		}
	}
	for _, slug := range []string{"apple-gift-card-us-25", "apple-gift-card-gb-50", "other"} {
		if got := readPageMetadata(config, slug, constants.LocaleEnUS, lookup); got.Image != card.Images[0] {
			t.Fatal(got.Image)
		}
	}
	card.Images[0] = "/custom-product.png"
	if got := readPageMetadata(config, "apple-gift-card-us-50", constants.LocaleEnUS, lookup); got.Image != card.Images[0] {
		t.Fatal(got.Image)
	}
	card.IsActive = false
	if got := readPageMetadata(config, "apple-gift-card-us-50", constants.LocaleEnUS, lookup); got != nil {
		t.Fatalf("unexpected unpublished card preview: %#v", got)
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
