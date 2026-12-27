package application

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/dujiao-next/internal/constants"
	cardsecretdomain "github.com/dujiao-next/internal/modules/cardsecret/domain"
	categorydomain "github.com/dujiao-next/internal/modules/catalog/category/domain"
	productdomain "github.com/dujiao-next/internal/modules/catalog/product/domain"
	fulfillmentapp "github.com/dujiao-next/internal/modules/fulfillment/application"
	fulfillmentgormstore "github.com/dujiao-next/internal/modules/fulfillment/infrastructure/gormstore"
	userdomain "github.com/dujiao-next/internal/modules/identity/user/domain"
	orderapp "github.com/dujiao-next/internal/modules/order/application"
	orderdomain "github.com/dujiao-next/internal/modules/order/domain"
	paymentcontract "github.com/dujiao-next/internal/modules/payment/contract"
	paymentdomain "github.com/dujiao-next/internal/modules/payment/domain"
	"github.com/dujiao-next/internal/modules/payment/infrastructure/gateway/provider"
	promotiondomain "github.com/dujiao-next/internal/modules/promotion/domain"
	promotiongormstore "github.com/dujiao-next/internal/modules/promotion/infrastructure/gormstore"
	resellercontract "github.com/dujiao-next/internal/modules/reseller/contract"
	"github.com/dujiao-next/internal/platform/database/gormdb"
	"github.com/dujiao-next/internal/shared/jsonmap"
	"github.com/dujiao-next/internal/shared/money"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

type starsTestQueue struct {
	affiliateRetryQueue
	mu   sync.Mutex
	jobs []uint
}

func (q *starsTestQueue) EnqueueOrderAutoFulfill(id uint) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.jobs = append(q.jobs, id)
	return nil
}

type failingStarsAccounting struct{}

func (failingStarsAccounting) PostOrderProfit(resellercontract.AccountingLedgerStore, *orderdomain.Order, *paymentdomain.Payment) error {
	return errors.New("accounting unavailable")
}

func setupStars(t *testing.T) (*PaymentService, *gorm.DB, *starsTestQueue, func() TelegramStarsInput) {
	t.Helper()
	previous := gormdb.DB
	t.Cleanup(func() { gormdb.DB = previous })
	s, db := setupPaymentServiceWalletTest(t)
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { sqlDB.Close() })
	if err := db.AutoMigrate(&cardsecretdomain.Secret{}, &promotiondomain.Promotion{}); err != nil {
		t.Fatal(err)
	}
	create := func(model any) {
		t.Helper()
		if err := db.Create(model).Error; err != nil {
			t.Fatal(err)
		}
	}
	user := &userdomain.User{Email: "demo@example.invalid", Status: constants.UserStatusActive}
	create(user)
	cat := &categorydomain.Category{Slug: "sample", NameJSON: jsonmap.JSON{"en-US": "Demo"}, IsActive: true}
	create(cat)
	price := money.FromDecimal(decimal.RequireFromString("45.62"))
	product := &productdomain.Product{CategoryID: cat.ID, Slug: "sample-product", TitleJSON: cat.NameJSON, PriceAmount: price,
		PurchaseType: constants.ProductPurchaseMember, FulfillmentType: constants.FulfillmentTypeAuto, IsActive: true}
	create(product)
	sku := &productdomain.ProductSKU{ProductID: product.ID, SKUCode: productdomain.DefaultSKUCode, PriceAmount: price, IsActive: true}
	create(sku)
	q := &starsTestQueue{}
	s.queue = q
	orders := orderapp.NewOrderService(orderapp.OrderServiceOptions{
		OrderStore: s.orderRepo, UserStore: s.userRepo, ProductStore: s.productRepo, ProductSKUStore: s.productSKURepo,
		PromotionRepo: promotiongormstore.New(db), Queue: q, SettingService: s.settingService, ExpireMinutes: 15,
	})
	makeOrder := func() TelegramStarsInput {
		t.Helper()
		for i := 0; i < 2; i++ {
			create(&cardsecretdomain.Secret{ProductID: product.ID, SKUID: sku.ID, Secret: fmt.Sprintf("fixture-%d", i), Status: cardsecretdomain.StatusAvailable})
		}
		order, err := orders.CreateOrder(orderapp.CreateOrderInput{UserID: user.ID, Items: []orderapp.CreateOrderItem{{ProductID: product.ID, SKUID: sku.ID, Quantity: 2, FulfillmentType: constants.FulfillmentTypeAuto}}})
		if err != nil {
			t.Fatal(err)
		}
		return TelegramStarsInput{OrderID: order.ID, OrderNo: order.OrderNo, UserID: user.ID, ProductID: product.ID, SKUID: sku.ID, Quantity: 2, Stars: 30,
			ChargeID: fmt.Sprintf("test-charge-%d", order.ID), QuoteKey: fmt.Sprintf("%032x", order.ID), OriginalAmount: "91.24", OriginalCurrency: "CNY"}
	}
	return s, db, q, makeOrder
}

func TestTelegramStarsSettlementAndDelivery(t *testing.T) {
	s, db, q, makeOrder := setupStars(t)
	in := makeOrder()
	start := make(chan struct{})
	results := make(chan error, 4)
	for i := 0; i < cap(results); i++ {
		go func() { <-start; results <- s.SettleTelegramStars(in) }()
	}
	close(start)
	for i := 0; i < cap(results); i++ {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	payments, err := s.paymentRepo.ListByOrderID(in.OrderID)
	if err != nil || len(payments) != 1 {
		t.Fatalf("payments=%d err=%v", len(payments), err)
	}
	p := payments[0]
	if p.Amount.StringFixed(2) != "30.00" || p.Currency != "XTR" || p.Status != constants.PaymentStatusSuccess || p.ProviderRef != in.ChargeID || p.GatewayOrderNo != in.QuoteKey ||
		!paymentCoveredOrderAmount(&p, p.Amount.Decimal).Equal(decimal.RequireFromString(in.OriginalAmount)) {
		t.Fatal("incorrect settlement snapshot")
	}
	order, err := s.orderRepo.GetByID(in.OrderID)
	if err != nil || order == nil || len(order.Children) != 1 || order.PaidAt == nil || order.Status != constants.OrderStatusPaid || order.Currency != "CNY" || order.OnlinePaidAmount.StringFixed(2) != in.OriginalAmount {
		t.Fatalf("invalid parent settlement, err=%v", err)
	}
	if len(q.jobs) != 1 || q.jobs[0] != order.Children[0].ID {
		t.Fatalf("fulfillment dispatch=%v", q.jobs)
	}
	fulfillment := fulfillmentapp.New(fulfillmentapp.Options{OrderStore: s.orderRepo, FulfillmentStore: fulfillmentgormstore.New(db), OrderQueue: q})
	delivery, err := fulfillment.CreateAuto(q.jobs[0])
	if err != nil || delivery.Payload != "fixture-0\nfixture-1" {
		t.Fatalf("delivery failed: %v", err)
	}
	if err := s.SettleTelegramStars(in); err != nil || len(q.jobs) != 1 {
		t.Fatalf("redelivery, err=%v jobs=%d", err, len(q.jobs))
	}
	changed := in
	changed.Stars += 2
	if err := s.SettleTelegramStars(changed); err == nil {
		t.Fatal("accepted different stars")
	}
	changed = in
	changed.ChargeID += "-different"
	if err := s.SettleTelegramStars(changed); err == nil {
		t.Fatal("accepted a second payment")
	}
	changed = in
	changed.QuoteKey = fmt.Sprintf("%032x", in.OrderID+1)
	if err := s.SettleTelegramStars(changed); err == nil {
		t.Fatal("accepted another quote for the same charge")
	}
	var used int64
	if err := db.Model(&cardsecretdomain.Secret{}).Where("status = ?", cardsecretdomain.StatusUsed).Count(&used).Error; err != nil || used != 2 {
		t.Fatalf("used=%d err=%v", used, err)
	}
}

func TestTelegramStarsRejectInvalidAndRollback(t *testing.T) {
	s, db, q, makeOrder := setupStars(t)
	in := makeOrder()
	for name, alter := range map[string]func(*TelegramStarsInput){
		"user":             func(x *TelegramStarsInput) { x.UserID++ },
		"order":            func(x *TelegramStarsInput) { x.OrderNo += "X" },
		"product":          func(x *TelegramStarsInput) { x.ProductID++ },
		"sku":              func(x *TelegramStarsInput) { x.SKUID++ },
		"quantity":         func(x *TelegramStarsInput) { x.Quantity = 1 },
		"amount":           func(x *TelegramStarsInput) { x.OriginalAmount = "91.25" },
		"amount precision": func(x *TelegramStarsInput) { x.OriginalAmount = "91.2401" },
		"currency":         func(x *TelegramStarsInput) { x.OriginalCurrency = "USD" },
		"quote":            func(x *TelegramStarsInput) { x.QuoteKey = "invalid" },
		"charge":           func(x *TelegramStarsInput) { x.ChargeID = " " },
		"maximum":          func(x *TelegramStarsInput) { x.Stars = 10001 },
		"zero":             func(x *TelegramStarsInput) { x.Stars = 0 },
	} {
		changed := in
		alter(&changed)
		if s.SettleTelegramStars(changed) == nil {
			t.Errorf("accepted invalid %s", name)
		}
	}
	s.resellerAccounting = failingStarsAccounting{}
	if s.SettleTelegramStars(in) == nil {
		t.Fatal("accounting failure did not roll back")
	}
	s.resellerAccounting = nil
	var count int64
	if err := db.Model(&paymentdomain.Payment{}).Count(&count).Error; err != nil || count != 0 || len(q.jobs) != 0 {
		t.Fatalf("partial payment, count=%d err=%v", count, err)
	}
	if err := s.SettleTelegramStars(in); err != nil {
		t.Fatal(err)
	}
	next := makeOrder()
	for _, reused := range []string{"charge", "quote"} {
		attempt := next
		if reused == "charge" {
			attempt.ChargeID = in.ChargeID
		} else {
			attempt.QuoteKey = in.QuoteKey
		}
		if err := s.SettleTelegramStars(attempt); err == nil {
			t.Fatalf("reused %s across orders", reused)
		}
	}
	if err := s.SettleTelegramStars(next); err != nil || len(q.jobs) != 2 {
		t.Fatalf("valid next settlement failed: %v", err)
	}
	// Existing non-Stars payments can have identical gateway numbers or empty references.
	for i := 0; i < 2; i++ {
		if err := db.Create(&paymentdomain.Payment{ProviderType: constants.PaymentProviderWallet, OrderID: next.OrderID}).Error; err != nil {
			t.Fatalf("unrelated provider blocked by index: %v", err)
		}
	}
}

func TestTelegramStarsUniqueClaimsSurviveRestartAndSoftDeletion(t *testing.T) {
	s, db, q, makeOrder := setupStars(t)
	first, second := makeOrder(), makeOrder()
	second.ChargeID = first.ChargeID
	if err := s.SettleTelegramStars(first); err != nil {
		t.Fatal(err)
	}
	if err := db.Model(&paymentdomain.Payment{}).Where("order_id = ?", first.OrderID).Update("deleted_at", time.Now()).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&paymentdomain.Payment{}); err != nil {
		t.Fatal(err)
	}
	if err := s.SettleTelegramStars(second); err == nil || len(q.jobs) != 1 {
		t.Fatal("soft-deleted charge was reused")
	}
	second.ChargeID = "new-charge"
	second.QuoteKey = first.QuoteKey
	if err := s.SettleTelegramStars(second); err == nil || len(q.jobs) != 1 {
		t.Fatal("soft-deleted quote was reused")
	}
}

func TestTelegramStarsRejectsRepricedSKU(t *testing.T) {
	s, db, _, makeOrder := setupStars(t)
	in := makeOrder()
	if err := db.Exec("UPDATE product_skus SET price_amount = price_amount + 1 WHERE id = ?", in.SKUID).Error; err != nil {
		t.Fatal(err)
	}
	if err := s.SettleTelegramStars(in); err != ErrPaymentAmountMismatch {
		t.Fatalf("expected mismatched amount, got %v", err)
	}
}

func TestTelegramStarsConcurrentOrdersCannotShareCharge(t *testing.T) {
	s, db, q, makeOrder := setupStars(t)
	first, second := makeOrder(), makeOrder()
	second.ChargeID = first.ChargeID
	start := make(chan struct{})
	results := make(chan error, 2)
	for _, input := range []TelegramStarsInput{first, second} {
		go func() {
			<-start
			results <- s.SettleTelegramStars(input)
		}()
	}
	close(start)
	if a, b := <-results, <-results; (a == nil) == (b == nil) || len(q.jobs) != 1 {
		t.Fatalf("expected one settlement and dispatch, results=%v,%v jobs=%d", a, b, len(q.jobs))
	}
	var count int64
	if err := db.Model(&orderdomain.Order{}).Where("paid_at IS NOT NULL").Count(&count).Error; err != nil || count != 2 {
		t.Fatalf("expected only one paid order and child, got %d, error=%v", count, err)
	}
}

func TestTelegramStarsRejectInvalidOrderState(t *testing.T) {
	for _, mutation := range []string{"canceled", "expired", "wallet", "discount", "another payment", "released", "mapped", "disabled payer", "channel restricted", "no queue"} {
		t.Run(mutation, func(t *testing.T) {
			s, db, q, makeOrder := setupStars(t)
			in := makeOrder()
			parent := db.Model(&orderdomain.Order{}).Where("id = ?", in.OrderID)
			var change *gorm.DB
			switch mutation {
			case "canceled":
				change = parent.Update("status", constants.OrderStatusCanceled)
			case "expired":
				change = parent.Update("expires_at", time.Now().Add(-time.Minute))
			case "wallet":
				change = parent.Update("wallet_paid_amount", 1)
			case "discount":
				change = parent.Update("promotion_discount_amount", 1)
			case "another payment":
				change = db.Create(&paymentdomain.Payment{OrderID: in.OrderID, ProviderType: constants.PaymentProviderOfficial, Status: constants.PaymentStatusPending})
			case "released":
				change = db.Model(&cardsecretdomain.Secret{}).Where("product_id = ?", in.ProductID).Update("status", cardsecretdomain.StatusAvailable)
			case "mapped":
				change = db.Model(&productdomain.Product{}).Where("id = ?", in.ProductID).Update("is_mapped", true)
			case "disabled payer":
				change = db.Model(&userdomain.User{}).Where("id = ?", in.UserID).Update("status", "disabled")
			case "channel restricted":
				change = db.Model(&productdomain.Product{}).Where("id = ?", in.ProductID).Update("payment_channel_ids", "[10]")
			case "no queue":
				s.queue = nil
			}
			if change != nil && (change.Error != nil || change.RowsAffected == 0) {
				t.Fatalf("mutate fixture: %v", change.Error)
			}
			if err := s.SettleTelegramStars(in); err == nil || len(q.jobs) != 0 {
				t.Fatalf("accepted %s", mutation)
			}
			var count int64
			if err := db.Model(&paymentdomain.Payment{}).Where("provider_type = ?", telegramStarsProvider).Count(&count).Error; err != nil || count != 0 {
				t.Fatalf("partial payment, count=%d err=%v", count, err)
			}
		})
	}
}

// recordingCapturer 捕获传入 ValidateConfig 的第二参数,用于回归测试。
type recordingCapturer struct {
	receivedMode string
}

func (r *recordingCapturer) Type() string { return "test_capturer" }

func (r *recordingCapturer) ValidateConfig(_ jsonmap.JSON, mode string) error {
	r.receivedMode = mode
	return errors.New("stop-test")
}

func (r *recordingCapturer) CreatePayment(_ context.Context, _ jsonmap.JSON, _ paymentcontract.GatewayCreateInput) (*paymentcontract.GatewayCreateResult, error) {
	return nil, errors.New("not-implemented")
}

func (r *recordingCapturer) QueryPayment(_ context.Context, _ jsonmap.JSON, _ string) (*paymentcontract.GatewayQueryResult, error) {
	return nil, errors.New("not-implemented")
}

// 防止重新引入 stripe/wechat capture 全部失败的回归:
// captureViaRegistry 必须把 channel.InteractionMode(而非 channel.ChannelType)
// 传给 Capturer.ValidateConfig,否则 stripe/wechat adapter 会判定 mode 非法。
func TestCaptureViaRegistry_PassesInteractionModeNotChannelType(t *testing.T) {
	cap := &recordingCapturer{}
	reg := provider.NewRegistry()
	reg.Register("test_provider", "test_channel", cap)

	svc := &PaymentService{paymentProviderRegistry: reg}

	channel := &paymentdomain.PaymentChannel{
		ID:              1,
		ProviderType:    "test_provider",
		ChannelType:     "test_channel",
		InteractionMode: constants.PaymentInteractionQR,
	}
	payment := &paymentdomain.Payment{
		ID:          1,
		ChannelID:   1,
		ProviderRef: "ref-123",
	}

	_, _ = svc.captureViaRegistry(CapturePaymentInput{}, payment, channel)

	if cap.receivedMode != channel.InteractionMode {
		t.Fatalf("ValidateConfig received mode=%q, want %q (channel.InteractionMode)",
			cap.receivedMode, channel.InteractionMode)
	}
	if cap.receivedMode == channel.ChannelType {
		t.Fatalf("regression: ValidateConfig received channel.ChannelType=%q", cap.receivedMode)
	}
}
