package application_test

import (
	"errors"
	"testing"

	"github.com/dujiao-next/internal/constants"
	carddomain "github.com/dujiao-next/internal/modules/cardsecret/domain"
	productdomain "github.com/dujiao-next/internal/modules/catalog/product/domain"
	coupondomain "github.com/dujiao-next/internal/modules/coupon/domain"
	orderapp "github.com/dujiao-next/internal/modules/order/application"
	orderdomain "github.com/dujiao-next/internal/modules/order/domain"
	resellerdomain "github.com/dujiao-next/internal/modules/reseller/domain"
	"github.com/dujiao-next/internal/shared/money"
	"github.com/shopspring/decimal"
)

func TestCreateOrderChecksFinalQuoteBeforeStockAndCouponWrites(t *testing.T) {
	f := newCouponLimitRaceFixture(t, "final_order_quote", 1, 0)
	if err := f.db.AutoMigrate(&carddomain.Secret{}); err != nil {
		t.Fatal(err)
	}
	if err := f.db.Model(&f.product).Update("fulfillment_type", constants.FulfillmentTypeAuto).Error; err != nil {
		t.Fatal(err)
	}
	card := carddomain.Secret{ProductID: f.product.ID, SKUID: f.sku.ID, Secret: "test-card", Status: carddomain.StatusAvailable}
	if err := f.db.Create(&card).Error; err != nil {
		t.Fatal(err)
	}
	svc := f.service(f.couponRepo, f.usageRepo)
	input := f.input(f.users[0].ID)
	preview, err := svc.PreviewOrder(input)
	if err != nil {
		t.Fatal(err)
	}
	if preview.TotalAmount.String() != "90.00" {
		t.Fatalf("discounted total = %s", preview.TotalAmount.String())
	}
	quote := orderdomain.CheckoutQuote{TotalAmount: preview.TotalAmount, Currency: preview.Currency}
	input.ExpectedQuote = &quote
	// Reproduce an admin edit between the last preview and the submit request.
	if err := f.db.Model(&f.sku).Update("price_amount", "100.01").Error; err != nil {
		t.Fatal(err)
	}
	if order, err := svc.CreateOrder(input); order != nil || !errors.Is(err, orderapp.ErrOrderQuoteChanged) {
		t.Fatalf("one-cent increase: got order=%v error=%v", order, err)
	}
	if err := f.db.Model(&f.sku).Update("price_amount", "99.99").Error; err != nil {
		t.Fatal(err)
	}
	if order, err := svc.CreateOrder(input); order != nil || !errors.Is(err, orderapp.ErrOrderQuoteChanged) {
		t.Fatalf("one-cent decrease: got order=%v error=%v", order, err)
	}
	if err := f.db.Model(&f.sku).Update("price_amount", "100.00").Error; err != nil {
		t.Fatal(err)
	}
	quote.Currency = "USD"
	if order, err := svc.CreateOrder(input); order != nil || !errors.Is(err, orderapp.ErrOrderQuoteChanged) {
		t.Fatalf("different currency: got order=%v error=%v", order, err)
	}
	for _, model := range []any{&orderdomain.Order{}, &orderdomain.OrderItem{}, &coupondomain.CouponUsage{}} {
		var count int64
		if err := f.db.Unscoped().Model(model).Count(&count).Error; err != nil || count != 0 {
			t.Fatalf("after rejection %T count=%d err=%v", model, count, err)
		}
	}
	var used coupondomain.Coupon
	if err := f.db.First(&used, f.coupon.ID).Error; err != nil || used.UsedCount != 0 {
		t.Fatalf("rejected coupon count=%d err=%v", used.UsedCount, err)
	}
	var stock carddomain.Secret
	if err := f.db.First(&stock, card.ID).Error; err != nil || stock.Status != carddomain.StatusAvailable || stock.OrderID != nil || stock.ReservedAt != nil || f.queue.enqueued.Load() != 0 {
		t.Fatalf("rejected checkout modified stock or queue, status=%q queue=%d err=%v", stock.Status, f.queue.enqueued.Load(), err)
	}
	quote.Currency = preview.Currency
	order, err := svc.CreateOrder(input)
	if err != nil || order == nil || !order.TotalAmount.Equal(quote.TotalAmount.Decimal) || order.Currency != quote.Currency {
		t.Fatalf("confirmed quote: order=%v err=%v", order, err)
	}
	if err := f.db.First(&stock, card.ID).Error; err != nil || stock.Status != carddomain.StatusReserved || stock.OrderID == nil || f.queue.enqueued.Load() != 1 {
		t.Fatalf("reservation status=%q queue=%d err=%v", stock.Status, f.queue.enqueued.Load(), err)
	}
	if err := f.db.First(&used, f.coupon.ID).Error; err != nil || used.UsedCount != 1 {
		t.Fatalf("accepted coupon count=%d err=%v", used.UsedCount, err)
	}
}

func TestCreateGuestOrderChecksResellerQuoteAfterPricing(t *testing.T) {
	f := newOrderResellerSnapshotFixture(t)
	if err := f.db.Model(&f.sku).Update("manual_stock_total", 3).Error; err != nil {
		t.Fatal(err)
	}
	input := orderapp.CreateGuestOrderInput{Email: "guest@example.invalid", OrderPassword: t.Name(), Tenant: f.tenant, Items: f.createInput(f.buyer.ID).Items}
	preview, err := f.svc.PreviewGuestOrder(input)
	if err != nil {
		t.Fatal(err)
	}
	if preview.TotalAmount.String() != "130.00" {
		t.Fatalf("reseller total = %s", preview.TotalAmount.String())
	}
	for _, quote := range []orderdomain.CheckoutQuote{
		{TotalAmount: money.FromDecimal(decimal.NewFromInt(100)), Currency: preview.Currency},
		{TotalAmount: preview.TotalAmount, Currency: "USD"},
	} {
		input.ExpectedQuote = &quote
		if order, err := f.svc.CreateGuestOrder(input); order != nil || !errors.Is(err, orderapp.ErrOrderQuoteChanged) {
			t.Fatalf("guest mismatch: order=%v err=%v", order, err)
		}
	}
	for _, model := range []any{&orderdomain.Order{}, &orderdomain.OrderItem{}, &resellerdomain.OrderSnapshot{}} {
		var count int64
		if err := f.db.Unscoped().Model(model).Count(&count).Error; err != nil || count != 0 {
			t.Fatalf("after rejection %T count=%d err=%v", model, count, err)
		}
	}
	var sku productdomain.ProductSKU
	if err := f.db.First(&sku, f.sku.ID).Error; err != nil || sku.ManualStockLocked != 0 || f.queue.enqueued != 0 {
		t.Fatalf("guest stock locked=%d queued=%d err=%v", sku.ManualStockLocked, f.queue.enqueued, err)
	}
	input.ExpectedQuote = &orderdomain.CheckoutQuote{TotalAmount: preview.TotalAmount, Currency: preview.Currency}
	order, err := f.svc.CreateGuestOrder(input)
	if err != nil || order == nil || !order.TotalAmount.Equal(preview.TotalAmount.Decimal) || order.Currency != preview.Currency {
		t.Fatalf("confirmed guest quote: order=%v err=%v", order, err)
	}
	if err := f.db.First(&sku, f.sku.ID).Error; err != nil || sku.ManualStockLocked != 1 || f.queue.enqueued != 1 {
		t.Fatalf("guest stock locked=%d queued=%d err=%v", sku.ManualStockLocked, f.queue.enqueued, err)
	}
}
