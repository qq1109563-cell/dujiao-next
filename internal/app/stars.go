package app

// This listener is deliberately separate from Gin and the public shop. Its only
// caller is the local Bot API consumer. Never expose it through a reverse proxy.
import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/dujiao-next/internal/app/container"
	"github.com/dujiao-next/internal/constants"
	userauth "github.com/dujiao-next/internal/modules/identity/userauth/application"
	orderapp "github.com/dujiao-next/internal/modules/order/application"
	orderdomain "github.com/dujiao-next/internal/modules/order/domain"
	paymentapp "github.com/dujiao-next/internal/modules/payment/application"
	"github.com/shopspring/decimal"
)

type starsOffer struct {
	Product     uint
	SKU         uint
	UnitStars   int
	UnitAmount  string
	Currency    string
	MaxQuantity int
}

type starsConfig struct {
	Socket         string
	CredentialFile string
	Enabled        bool
	Offers         []starsOffer
}

type starsRequest struct {
	Operation string
	UID       int64
	Product   uint
	SKU       uint
	Quantity  int
	Stars     int
	Amount    string
	Currency  string
	Key       string
	Order     string
	Charge    string
}

type starsService struct {
	cfg    starsConfig
	token  string
	deps   *container.Container
	server *http.Server
}

var starsKey = regexp.MustCompile("^[a-f0-9]{32}$")
var starsPrice = regexp.MustCompile(`^(0|[1-9][0-9]{0,9})\.[0-9]{2}$`)
var starsCurrency = regexp.MustCompile("^[A-Z]{3}$")

func (cfg starsConfig) validate() error {
	if !filepath.IsAbs(cfg.Socket) || !filepath.IsAbs(cfg.CredentialFile) || (cfg.Enabled && len(cfg.Offers) == 0) {
		return errors.New("invalid local Stars settings")
	}
	seen := make(map[uint]bool)
	for _, o := range cfg.Offers {
		if o.Product == 0 || o.SKU == 0 || seen[o.Product] || o.UnitStars < 1 || o.UnitStars > 10000 ||
			o.MaxQuantity < 1 || o.MaxQuantity > 10 || o.MaxQuantity*o.UnitStars > 10000 ||
			!starsPrice.MatchString(o.UnitAmount) || o.UnitAmount == "0.00" || !starsCurrency.MatchString(o.Currency) ||
			o.Currency == "XTR" {
			return errors.New("invalid or duplicate Stars offer")
		}
		seen[o.Product] = true
	}
	return nil
}

func newStarsService(path string, c *container.Container) (*starsService, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	var cfg starsConfig
	dec := json.NewDecoder(file)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&cfg); err != nil || dec.Decode(new(any)) != io.EOF {
		return nil, errors.New("invalid Stars configuration")
	}
	if err := cfg.validate(); err != nil {
		return nil, err
	}
	secret, err := os.ReadFile(cfg.CredentialFile)
	if err != nil {
		return nil, err
	}
	token := strings.TrimSpace(string(secret))
	if len(token) < 32 || len(token) > 256 || strings.ContainsAny(token, " \t\r\n") {
		return nil, errors.New("invalid Stars service credential")
	}
	s := &starsService{cfg: cfg, token: token, deps: c}
	s.server = &http.Server{
		Handler: s, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: 12 * time.Second, IdleTimeout: 8 * time.Second, MaxHeaderBytes: 4096,
	}
	return s, nil
}

func (s *starsService) Name() string { return "telegram-stars" }

func (s *starsService) Start(context.Context) error {
	// The directory is provisioned by the operator. Never remove another process's socket.
	st, err := os.Stat(filepath.Dir(s.cfg.Socket))
	if err != nil || !st.IsDir() || st.Mode().Perm()&0022 != 0 {
		return errors.New("Stars socket needs a directory not writable by group or others")
	}
	ln, err := net.Listen("unix", s.cfg.Socket)
	if err != nil {
		return err
	}
	defer ln.Close()
	if err := os.Chmod(s.cfg.Socket, 0660); err != nil {
		return err
	}
	if err := s.server.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func (s *starsService) Stop(ctx context.Context) error { return s.server.Shutdown(ctx) }

func (s *starsService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodPost || r.URL.Path != "/v1/checkout" ||
		subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+s.token)) != 1 {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	var q starsRequest
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	d.DisallowUnknownFields()
	if d.Decode(&q) != nil || d.Decode(new(any)) != io.EOF || q.UID <= 0 || q.UID >= 1<<52 {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	data, code := s.process(q)
	if code != "" {
		data = map[string]any{"error": code}
	}
	_ = json.NewEncoder(w).Encode(data)
}

func (s *starsService) offer(q starsRequest) (starsOffer, bool) {
	if !s.cfg.Enabled || !s.deps.QueueClient.Enabled() || s.deps.SettingService.GetWalletOnlyPayment() {
		return starsOffer{}, false
	}
	for _, o := range s.cfg.Offers {
		if o.Product != q.Product {
			continue
		}
		p, err := s.deps.ProductRepo.GetByID(strconv.FormatUint(uint64(q.Product), 10))
		if err != nil || p == nil || !p.IsActive || p.IsMapped || p.FulfillmentType != constants.FulfillmentTypeAuto ||
			len(p.SKUs) != 1 || p.SKUs[0].ID != o.SKU || p.SKUs[0].ProductID != p.ID || !p.SKUs[0].IsActive ||
			p.SKUs[0].PriceAmount.StringFixed(2) != o.UnitAmount || p.PriceAmount.StringFixed(2) != o.UnitAmount ||
			(strings.TrimSpace(p.PaymentChannelIDs) != "" && strings.TrimSpace(p.PaymentChannelIDs) != "[]") {
			break
		}
		currency, err := s.deps.SettingService.GetSiteCurrency(constants.SiteCurrencyDefault)
		if err != nil || o.Currency != currency || p.MinPurchaseQuantity > 1 {
			break
		}
		if p.MaxPurchaseQuantity > 0 && p.MaxPurchaseQuantity < o.MaxQuantity {
			o.MaxQuantity = p.MaxPurchaseQuantity
		}
		return o, true
	}
	return starsOffer{}, false
}

func (q starsRequest) matches(o starsOffer) bool {
	if q.Product != o.Product || q.SKU != o.SKU || q.Quantity < 1 || q.Quantity > o.MaxQuantity ||
		q.Currency != o.Currency || q.Stars != o.UnitStars*q.Quantity || !starsKey.MatchString(q.Key) {
		return false
	}
	amount, err := decimal.NewFromString(o.UnitAmount)
	return err == nil && amount.Mul(decimal.NewFromInt(int64(q.Quantity))).StringFixed(2) == q.Amount
}

func (s *starsService) user(uid int64, create bool) (uint, error) {
	id := strconv.FormatInt(uid, 10)
	identity, err := s.deps.ExternalIdentityStore.GetByProviderUserID(constants.UserOAuthProviderTelegram, id)
	if err != nil {
		return 0, err
	}
	if identity == nil && create {
		u, _, _, err := s.deps.UserAuthService.ProvisionTelegramChannelIdentity(userauth.TelegramChannelIdentityInput{ChannelUserID: id})
		if err != nil || u == nil {
			return 0, errors.New("identity unavailable")
		}
		return u.ID, nil
	}
	if identity == nil {
		return 0, errors.New("no identity")
	}
	u, err := s.deps.UserStore.GetByID(identity.UserID)
	if err != nil || u == nil || u.Status != constants.UserStatusActive {
		return 0, errors.New("user unavailable")
	}
	return u.ID, nil
}

func (q starsRequest) orderMatches(o *orderdomain.Order, user uint) bool {
	if o == nil || o.ParentID != nil || o.ResellerID != nil || o.UserID != user || o.Currency != q.Currency ||
		o.TotalAmount.StringFixed(2) != q.Amount || !o.WalletPaidAmount.Decimal.IsZero() || len(o.Children) != 1 ||
		len(o.Children[0].Items) != 1 {
		return false
	}
	i := o.Children[0].Items[0]
	return i.ProductID == q.Product && i.SKUID == q.SKU && i.Quantity == q.Quantity &&
		i.FulfillmentType == constants.FulfillmentTypeAuto && o.OriginalAmount.Decimal.Equal(o.TotalAmount.Decimal) &&
		i.OriginalTotalPrice.Decimal.Equal(o.TotalAmount.Decimal) && o.PromotionID == nil && o.CouponID == nil
}

func (s *starsService) process(q starsRequest) (any, string) {
	c := s.deps
	switch q.Operation {
	case "offer", "reserve", "precheck":
		o, ok := s.offer(q)
		if !ok {
			return nil, "closed"
		}
		if q.Operation == "offer" {
			return o, ""
		}
		if !q.matches(o) {
			return nil, "price_changed"
		}
	case "settle", "cancel", "status", "delivery":
		if !starsKey.MatchString(q.Key) || q.Order == "" || len(q.Order) > 128 {
			return nil, "invalid"
		}
	default:
		return nil, "invalid"
	}
	user, err := s.user(q.UID, q.Operation == "reserve")
	if err != nil || user == 0 {
		return nil, "identity"
	}
	var order *orderdomain.Order
	if q.Operation == "reserve" {
		// The bot has a shared server IP. Keep the per-account order risk policy.
		input := orderapp.CreateOrderInput{
			UserID: user, SkipIPRiskControl: true,
			Items: []orderapp.CreateOrderItem{{
				ProductID: q.Product, SKUID: q.SKU, Quantity: q.Quantity, FulfillmentType: constants.FulfillmentTypeAuto,
			}},
		}
		order, err = c.OrderService.CreateOrder(input)
		if err != nil || order == nil {
			return nil, "unavailable"
		}
		if !q.orderMatches(order, user) || order.ExpiresAt == nil || order.Status != constants.OrderStatusPendingPayment {
			_, _ = c.OrderService.CancelOrder(order.ID, user)
			return nil, "price_changed"
		}
		return map[string]any{"order": order.OrderNo, "expires": order.ExpiresAt.Unix()}, ""
	}
	order, err = c.OrderService.GetOrderByUserOrderNo(q.Order, user)
	if err != nil || !q.orderMatches(order, user) || order.OrderNo != q.Order {
		return nil, "not_found"
	}
	switch q.Operation {
	case "precheck":
		if order.Status != constants.OrderStatusPendingPayment || order.PaidAt != nil || order.ExpiresAt == nil ||
			time.Until(*order.ExpiresAt) < 30*time.Second {
			return nil, "expired"
		}
		rows, err := c.CardSecretRepo.ListByOrderAndStatus(order.Children[0].ID, "reserved")
		if err != nil || len(rows) != q.Quantity {
			return nil, "unavailable"
		}
		for _, row := range rows {
			if row.ProductID != q.Product || row.SKUID != q.SKU {
				return nil, "unavailable"
			}
		}
		payments, err := c.PaymentStore.ListByOrderID(order.ID)
		if err != nil || len(payments) != 0 {
			return nil, "payment_exists"
		}
	case "cancel":
		if order.Status != constants.OrderStatusCanceled {
			if _, err = c.OrderService.CancelOrder(order.ID, user); err != nil {
				return nil, "cannot_cancel"
			}
		}
		return map[string]any{"status": "canceled"}, ""
	case "settle":
		// The local caller must validate Telegram's successful_payment before this
		// call. Never accept browser data or a pre_checkout_query as proof of funds.
		if q.Charge == "" || len(q.Charge) > 512 {
			return nil, "invalid"
		}
		if order.PaidAt == nil {
			o, ok := s.offer(q)
			if !ok || !q.matches(o) {
				return nil, "review"
			}
		}
		err = c.PaymentService.SettleTelegramStars(paymentapp.TelegramStarsInput{
			OrderID: order.ID, UserID: user, OrderNo: q.Order, ProductID: q.Product, SKUID: q.SKU,
			Quantity: q.Quantity, Stars: q.Stars, ChargeID: q.Charge, QuoteKey: q.Key,
			OriginalAmount: q.Amount, OriginalCurrency: q.Currency,
		})
		if err != nil {
			return nil, "review"
		}
		return map[string]any{"status": "paid"}, ""
	case "delivery":
		pay, err := c.PaymentStore.GetByGatewayOrderNo(q.Key)
		if err != nil || pay == nil || pay.OrderID != order.ID || pay.ProviderType != "telegram_stars" ||
			pay.Status != constants.PaymentStatusSuccess || pay.ProviderRef != q.Charge || q.Charge == "" ||
			order.PaidAt == nil || !order.RefundedAmount.Decimal.IsZero() {
			return nil, "not_paid"
		}
		ship := order.Children[0].Fulfillment
		if ship != nil && ship.Status == "delivered" && ship.Type == "auto" && ship.Payload != "" {
			return map[string]any{"status": "delivered", "delivery": ship.Payload}, ""
		}
	}
	return map[string]any{"status": order.Status}, ""
}
