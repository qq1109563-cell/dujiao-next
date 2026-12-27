package application

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/dujiao-next/internal/constants"
	"github.com/dujiao-next/internal/logger"
	"github.com/dujiao-next/internal/shared/jsonmap"
	"github.com/dujiao-next/internal/shared/money"

	orderapp "github.com/dujiao-next/internal/modules/order/application"
	orderdomain "github.com/dujiao-next/internal/modules/order/domain"
	paymentcontract "github.com/dujiao-next/internal/modules/payment/contract"
	paymentdomain "github.com/dujiao-next/internal/modules/payment/domain"
	walletcontract "github.com/dujiao-next/internal/modules/wallet/contract"
	walletdomain "github.com/dujiao-next/internal/modules/wallet/domain"

	"github.com/shopspring/decimal"
)

// CapturePaymentInput 捕获支付输入。
type CapturePaymentInput struct {
	PaymentID uint
	Context   context.Context
}

func (s *PaymentService) CapturePayment(input CapturePaymentInput) (*paymentdomain.Payment, error) {
	if input.PaymentID == 0 {
		return nil, ErrPaymentInvalid
	}
	payment, err := s.paymentRepo.GetByID(input.PaymentID)
	if err != nil {
		return nil, ErrPaymentUpdateFailed
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}
	if payment.Status == constants.PaymentStatusSuccess {
		return payment, nil
	}

	channel, err := s.channelRepo.GetByID(payment.ChannelID)
	if err != nil {
		return nil, ErrPaymentUpdateFailed
	}
	if channel == nil {
		return nil, ErrPaymentChannelNotFound
	}

	providerType := strings.ToLower(strings.TrimSpace(channel.ProviderType))
	if providerType != constants.PaymentProviderOfficial {
		return nil, ErrPaymentProviderNotSupported
	}
	if strings.TrimSpace(payment.ProviderRef) == "" {
		return nil, ErrPaymentInvalid
	}

	// 统一通过 Registry 路由。Registry.Lookup 会返回 channel 对应的 adapter,
	// 如果 adapter 不实现 Capturer,type assertion 失败,返回 ErrPaymentProviderNotSupported。
	// 因此无需在此显式检查 channel 是否支持 capture。
	return s.captureViaRegistry(input, payment, channel)
}

// captureViaRegistry 通过 PaymentProviderRegistry 路由调用 QueryPayment。
// stripe + paypal + wechat 实现了 paymentcontract.GatewayCapturer 接口,其它 channel
// (alipay / epay / epusdt / bepusdt / tokenpay / okpay) 仅实现 webhook 回调,
// type assertion 失败时返回 ErrPaymentProviderNotSupported。
func (s *PaymentService) captureViaRegistry(input CapturePaymentInput, payment *paymentdomain.Payment, channel *paymentdomain.PaymentChannel) (*paymentdomain.Payment, error) {
	logger.Infow("payment_capture_via_registry",
		"payment_id", payment.ID,
		"provider_type", channel.ProviderType,
		"channel_type", channel.ChannelType,
	)
	if s.paymentProviderRegistry == nil {
		return nil, ErrPaymentProviderNotSupported
	}
	p, ok := s.paymentProviderRegistry.Lookup(channel.ProviderType, channel.ChannelType)
	if !ok {
		return nil, ErrPaymentProviderNotSupported
	}
	capturer, ok := p.(paymentcontract.GatewayCapturer)
	if !ok {
		logger.Warnw("payment_provider_capture_not_implemented",
			"provider_type", channel.ProviderType,
			"channel_type", channel.ChannelType,
		)
		return nil, ErrPaymentProviderNotSupported
	}

	// 第二参数是 interactionMode,不是 channelType。stripe/wechat adapter
	// 会拒绝任何非法 mode,传 channelType 会导致  一律 ErrConfigInvalid。
	if err := capturer.ValidateConfig(channel.ConfigJSON, channel.InteractionMode); err != nil {
		return nil, mapProviderErrorToService(err)
	}

	ctx, cancel := detachOutboundRequestContext(input.Context)
	defer cancel()

	queryResult, err := capturer.QueryPayment(ctx, channel.ConfigJSON, payment.ProviderRef)
	if err != nil {
		return nil, mapProviderErrorToService(err)
	}

	payload := jsonmap.JSON{}
	if queryResult.Payload != nil {
		payload = queryResult.Payload
	}
	status := strings.TrimSpace(queryResult.Status)
	if status == "" {
		status = constants.PaymentStatusPending
	}

	callbackInput := PaymentCallbackInput{
		PaymentID:   payment.ID,
		ChannelID:   channel.ID,
		Status:      status,
		ProviderRef: pickFirstNonEmpty(queryResult.ProviderRef, payment.ProviderRef),
		Amount:      queryResult.Amount,
		Currency:    strings.ToUpper(strings.TrimSpace(queryResult.Currency)),
		PaidAt:      queryResult.PaidAt,
		Payload:     payload,
	}
	return s.HandleCallback(callbackInput)
}

// mapProviderErrorToService 把 provider.ErrXxx 转换为 service 层的 ErrPaymentXxx。
func mapProviderErrorToService(err error) error {
	if err == nil {
		return nil
	}
	switch {
	case errors.Is(err, paymentcontract.ErrGatewayConfigInvalid):
		return fmt.Errorf("%w: %v", ErrPaymentChannelConfigInvalid, err)
	case errors.Is(err, paymentcontract.ErrGatewayRequestFailed), errors.Is(err, paymentcontract.ErrGatewayAuthFailed):
		return fmt.Errorf("%w: %v", ErrPaymentGatewayRequestFailed, err)
	case errors.Is(err, paymentcontract.ErrGatewayResponseInvalid), errors.Is(err, paymentcontract.ErrGatewaySignatureInvalid):
		return fmt.Errorf("%w: %v", ErrPaymentGatewayResponseInvalid, err)
	case errors.Is(err, paymentcontract.ErrGatewayUnsupportedChannel), errors.Is(err, paymentcontract.ErrGatewayProviderNotFound):
		return ErrPaymentProviderNotSupported
	default:
		return fmt.Errorf("%w: %v", ErrPaymentGatewayRequestFailed, err)
	}
}

// TelegramStarsInput 仅由已核验 Telegram successful_payment、私聊身份和报价的
// 受信本机接收端构造。OriginalAmount 是商城原币种下整个订单的金额。
type TelegramStarsInput struct {
	OrderID, UserID, ProductID, SKUID uint
	Quantity, Stars                   int
	OrderNo, ChargeID, QuoteKey       string
	OriginalAmount, OriginalCurrency  string
}

const telegramStarsProvider = "telegram_stars"

var (
	starsQuotePattern    = regexp.MustCompile("^[0-9a-f]{32}$")
	starsChargePattern   = regexp.MustCompile("^[!-~]{1,512}$")
	starsAmountPattern   = regexp.MustCompile("^(0|[1-9][0-9]{0,17})([.][0-9]{1,2})?$")
	starsCurrencyPattern = regexp.MustCompile("^[A-Z]{3}$")
)

// SettleTelegramStars 以 XTR 记支付，以商城原币种记订单。仅首次提交后派发履约任务。
func (s *PaymentService) SettleTelegramStars(in TelegramStarsInput) error {
	if in.OrderID == 0 || in.UserID == 0 || in.ProductID == 0 || in.SKUID == 0 || in.Quantity < 1 ||
		in.Stars > 10000 || in.Stars < in.Quantity || in.Stars%in.Quantity != 0 || in.OrderNo == "" ||
		!starsQuotePattern.MatchString(in.QuoteKey) || !starsChargePattern.MatchString(in.ChargeID) ||
		!starsAmountPattern.MatchString(in.OriginalAmount) || !starsCurrencyPattern.MatchString(in.OriginalCurrency) || in.OriginalCurrency == "XTR" {
		return ErrPaymentInvalid
	}
	amount, err := decimal.NewFromString(in.OriginalAmount)
	if err != nil || !amount.IsPositive() {
		return ErrPaymentAmountMismatch
	}
	// 设置服务使用独立连接，必须在开启 SQLite 事务前读取。
	walletOnly := s.settingService != nil && s.settingService.GetWalletOnlyPayment()
	var paid *orderdomain.Order
	var payment *paymentdomain.Payment
	err = s.paymentRepo.WithinTransaction(func(tx paymentcontract.Transaction) error {
		order, err := tx.Orders().GetByIDForUpdateWithChildren(in.OrderID)
		if err != nil {
			return orderapp.ErrOrderFetchFailed
		}
		if order == nil || order.OrderNo != in.OrderNo || order.ParentID != nil || order.UserID != in.UserID ||
			order.ResellerID != nil || len(order.Children) != 1 || len(order.Items) != 0 {
			return ErrPaymentInvalid
		}
		// Preload 不会自动锁定子单。按父、子、预占卡密的顺序加锁。
		child, err := tx.Orders().GetByIDForUpdate(order.Children[0].ID)
		if err != nil || child == nil || child.ParentID == nil || *child.ParentID != order.ID ||
			child.UserID != in.UserID || child.ResellerID != nil || len(order.Children[0].Items) != 1 {
			return ErrPaymentInvalid
		}
		child.Items = order.Children[0].Items
		order.Children[0] = *child
		item := child.Items[0]
		if item.ProductID != in.ProductID || item.SKUID != in.SKUID || item.Quantity != in.Quantity || item.FulfillmentType != constants.FulfillmentTypeAuto {
			return ErrPaymentInvalid
		}
		if order.Currency != in.OriginalCurrency || child.Currency != in.OriginalCurrency {
			return ErrPaymentCurrencyMismatch
		}
		if !order.TotalAmount.Equal(amount) || !child.TotalAmount.Equal(amount) || !item.TotalPrice.Equal(amount) ||
			!item.OriginalTotalPrice.Equal(amount) || !item.OriginalUnitPrice.Equal(item.UnitPrice.Decimal) ||
			!item.CouponDiscount.IsZero() || !item.PromotionDiscount.IsZero() || !item.MemberDiscount.IsZero() || !item.WholesaleDiscount.IsZero() ||
			!item.UnitPrice.Mul(decimal.NewFromInt(int64(in.Quantity))).Equal(amount) {
			return ErrPaymentAmountMismatch
		}
		payments, err := tx.Payments().ListByOrderID(order.ID)
		if err != nil {
			return ErrPaymentUpdateFailed
		}
		stars := decimal.NewFromInt(int64(in.Stars))
		// 保留原币种与订单事实快照，ID 不经 JSON 浮点转换。
		facts := jsonmap.JSON{
			"original_amount": amount.StringFixed(2), "original_currency": in.OriginalCurrency,
			"order_no": in.OrderNo, "user_id": fmt.Sprint(in.UserID), "product_id": fmt.Sprint(in.ProductID),
			"sku_id": fmt.Sprint(in.SKUID), "quantity": fmt.Sprint(in.Quantity),
		}
		if len(payments) != 0 {
			p := payments[0]
			// 已履约后商品可下架、卡密已使用。重试只核对不可变的成交事实。
			if len(payments) != 1 || order.PaidAt == nil || child.PaidAt == nil || p.PaidAt == nil ||
				p.Status != constants.PaymentStatusSuccess || p.ProviderType != telegramStarsProvider || p.ExceptionCode != "" ||
				p.ProviderRef != in.ChargeID || p.GatewayOrderNo != in.QuoteKey || p.Currency != "XTR" || !p.Amount.Equal(stars) {
				return ErrPaymentInvalid
			}
			for k, value := range facts {
				if p.ProviderPayload[k] != value {
					return ErrPaymentInvalid
				}
			}
			return nil
		}
		if walletOnly {
			return walletcontract.ErrOnlyPaymentRequired
		}
		if s.queue == nil || !s.queue.Enabled() {
			return ErrQueueUnavailable
		}
		if err := validateStarsReservation(tx, child.ID, in); err != nil {
			return err
		}
		now := time.Now()
		for _, part := range []*orderdomain.Order{order, child} {
			if part.Status != constants.OrderStatusPendingPayment || part.PaidAt != nil || part.CanceledAt != nil ||
				part.ExpiresAt == nil || !part.ExpiresAt.After(now) {
				return orderapp.ErrOrderStatusInvalid
			}
			// 商城建单时 online_paid_amount 已填入应收总额，不能据此认定付过款。
			if part.PromotionID != nil || part.CouponID != nil || !part.WalletPaidAmount.IsZero() ||
				!part.RefundedAmount.IsZero() || !part.OnlinePaidAmount.Equal(amount) ||
				!part.OriginalAmount.Equal(amount) || !part.DiscountAmount.IsZero() || !part.MemberDiscountAmount.IsZero() ||
				!part.PromotionDiscountAmount.IsZero() || !part.WholesaleDiscountAmount.IsZero() {
				return ErrPaymentAmountMismatch
			}
		}
		payment = &paymentdomain.Payment{
			OrderID: order.ID, ProviderType: telegramStarsProvider, ChannelType: telegramStarsProvider,
			InteractionMode: "invoice", ProviderRef: in.ChargeID, GatewayOrderNo: in.QuoteKey,
			Amount: money.FromDecimal(stars), Currency: "XTR", FeePolicy: constants.PaymentFeePolicyNone,
			Status: constants.PaymentStatusSuccess, CreatedAt: now, UpdatedAt: now, PaidAt: &now, CallbackAt: &now,
			ProviderPayload: facts,
		}
		// 数据库分别约束不同订单上的流水号和报价号，避免并发复用。
		if err := tx.Payments().Create(payment); err != nil {
			return ErrPaymentCreateFailed
		}
		if err := s.markOrderPaid(tx, order, now); err != nil {
			return err
		}
		if s.resellerAccounting != nil {
			if err := s.resellerAccounting.PostOrderProfit(tx.ResellerAccounting(), order, payment); err != nil {
				return err
			}
		}
		paid = order
		return nil
	})
	if err == nil && paid != nil {
		s.enqueueOrderPaidAsync(paid, payment, paymentLogger("order_id", in.OrderID, "payment_id", payment.ID))
	}
	return err
}

func validateStarsReservation(tx paymentcontract.Transaction, childID uint, in TelegramStarsInput) error {
	others, err := tx.Payments().ListByOrderID(childID)
	if err != nil || len(others) != 0 {
		return ErrPaymentInvalid
	}
	products, err := tx.Products().ListByIDs([]uint{in.ProductID})
	if err != nil || len(products) != 1 || !products[0].IsActive || products[0].IsMapped || products[0].FulfillmentType != constants.FulfillmentTypeAuto {
		return ErrProductFetchFailed
	}
	if computeProductChannelIntersection(products) != nil {
		return ErrPaymentChannelNotAllowedForProduct
	}
	sku, err := tx.ProductSKUs().GetByID(in.SKUID)
	if err != nil || sku == nil || !sku.IsActive || sku.ProductID != in.ProductID {
		return ErrProductFetchFailed
	}
	// The storefront price may change between the bot's last check and this transaction.
	amount, err := decimal.NewFromString(in.OriginalAmount)
	if err != nil || !sku.PriceAmount.Equal(products[0].PriceAmount.Decimal) ||
		!sku.PriceAmount.Mul(decimal.NewFromInt(int64(in.Quantity))).Equal(amount) {
		return ErrPaymentAmountMismatch
	}
	if _, found, err := tx.Fulfillments().FindByOrderIDForUpdate(childID); err != nil || found {
		return ErrPaymentInvalid
	}
	reserved, err := tx.LockReservedCards(in.UserID, childID, in.ProductID, in.SKUID, in.Quantity)
	if err != nil || !reserved {
		return orderapp.ErrCardSecretInsufficient
	}
	return nil
}

// ManualConfirmPaymentInput 后台人工确认支付输入。
type ManualConfirmPaymentInput struct {
	OrderID     uint
	PaymentID   uint // 必填：明确要确认的那一条支付记录
	AdminID     uint
	ProviderRef string // 第三方支付流水号 / 链上交易 Hash（可选）
	Remark      string
}

// ManualConfirmPayment 管理员在支付渠道侧核实到账后，手动把订单恢复为已支付并继续履约。
//
// 它复用支付回调的事务路径（金额/币种校验、库存消耗、分销利润入账），
// 提交后同样触发自动发货、邮件、通知、采购等后续流程，不是简单改订单状态。
// 订单已被超时取消时，会在同一事务内重开订单并重新占用自动发货卡密，库存不足则整体回滚。
func (s *PaymentService) ManualConfirmPayment(input ManualConfirmPaymentInput) (*paymentdomain.Payment, error) {
	if input.OrderID == 0 || input.AdminID == 0 || input.PaymentID == 0 {
		return nil, ErrPaymentInvalid
	}
	order, err := s.orderRepo.GetByID(input.OrderID)
	if err != nil {
		return nil, orderapp.ErrOrderFetchFailed
	}
	if order == nil {
		return nil, orderapp.ErrOrderNotFound
	}
	if order.ParentID != nil || order.PaidAt != nil ||
		(order.Status != constants.OrderStatusPendingPayment && order.Status != constants.OrderStatusCanceled) {
		return nil, orderapp.ErrOrderStatusInvalid
	}

	payment, err := s.loadManualConfirmPayment(order.ID, input.PaymentID)
	if err != nil {
		return nil, err
	}

	ref := strings.TrimSpace(input.ProviderRef)
	callbackRef := ""
	if strings.TrimSpace(payment.ProviderRef) == "" {
		callbackRef = ref
	}
	now := time.Now()
	return s.HandleCallback(PaymentCallbackInput{
		PaymentID:   payment.ID,
		OrderNo:     order.OrderNo,
		ChannelID:   payment.ChannelID,
		Status:      constants.PaymentStatusSuccess,
		ProviderRef: callbackRef,
		Amount:      payment.Amount,
		Currency:    payment.Currency,
		Payload: jsonmap.JSON{
			"manual_confirm": jsonmap.JSON{
				"admin_id":                input.AdminID,
				"remark":                  strings.TrimSpace(input.Remark),
				"provider_ref":            ref,
				"previous_order_status":   order.Status,
				"previous_payment_status": payment.Status,
				"confirmed_at":            now.Format(time.RFC3339),
			},
		},
		manualConfirm: true,
	})
}

// loadManualConfirmPayment 取出管理员明确指定要确认的支付记录：必须属于该订单。
// 异常码为 underpaid_payment_succeeded 的记录，款项已转入用户余额，不能再拿来履约，否则会重复给付。
func (s *PaymentService) loadManualConfirmPayment(orderID, paymentID uint) (*paymentdomain.Payment, error) {
	payment, err := s.paymentRepo.GetByID(paymentID)
	if err != nil {
		return nil, ErrPaymentUpdateFailed
	}
	if payment == nil {
		return nil, ErrPaymentNotFound
	}
	if payment.OrderID != orderID {
		return nil, ErrPaymentInvalid
	}
	if payment.ExceptionCode == constants.PaymentExceptionUnderpaidSucceeded {
		return nil, ErrPaymentUnderpaidCredited
	}
	return payment, nil
}

// GetWalletRechargeDetail 根据充值单 ID 查询充值单及其关联的支付记录。
// 充值单不存在时返回 ErrRechargeNotFound；关联支付查询失败时保留充值单并返回错误。
func (s *PaymentService) GetWalletRechargeDetail(id uint) (*walletdomain.RechargeOrder, *paymentdomain.Payment, error) {
	recharge, err := s.walletRepo.GetRechargeOrderByID(id)
	if err != nil {
		return nil, nil, ErrPaymentUpdateFailed
	}
	if recharge == nil {
		return nil, nil, walletcontract.ErrRechargeNotFound
	}
	payment, err := s.GetPayment(recharge.PaymentID)
	return recharge, payment, err
}

// ManualConfirmWalletRechargeInput 管理端人工确认充值支付的输入。
type ManualConfirmWalletRechargeInput struct {
	RechargeID  uint
	PaymentID   uint
	AdminID     uint
	ProviderRef string
	Remark      string
}

// ManualConfirmWalletRecharge 在管理员核实渠道到账后，人工确认充值支付并将充值金额计入用户钱包。
func (s *PaymentService) ManualConfirmWalletRecharge(input ManualConfirmWalletRechargeInput) (*paymentdomain.Payment, error) {
	if input.RechargeID == 0 || input.AdminID == 0 || input.PaymentID == 0 {
		return nil, ErrPaymentInvalid
	}
	recharge, payment, err := s.GetWalletRechargeDetail(input.RechargeID)
	if err != nil {
		return nil, err
	}
	if payment == nil || payment.OrderID != 0 || payment.ID != input.PaymentID {
		return nil, ErrPaymentInvalid
	}
	ref := strings.TrimSpace(input.ProviderRef)
	callbackRef := ""
	if strings.TrimSpace(payment.ProviderRef) == "" {
		callbackRef = ref
	}
	return s.HandleCallback(PaymentCallbackInput{
		PaymentID: payment.ID, ChannelID: payment.ChannelID, OrderNo: recharge.RechargeNo,
		ProviderRef: callbackRef, Status: constants.PaymentStatusSuccess, Amount: payment.Amount, Currency: payment.Currency,
		Payload:       jsonmap.JSON{"manual_confirm": jsonmap.JSON{"admin_id": input.AdminID, "remark": strings.TrimSpace(input.Remark), "provider_ref": ref, "confirmed_at": time.Now().Format(time.RFC3339)}},
		manualConfirm: true,
	})
}

// GetWalletRechargeRefundFeeSnapshot 查询充值退款可冲回的商家承担渠道手续费快照。
// 仅返回与充值单币种一致、无支付异常的成功在线支付；客户承担的手续费不属于商家成本。
func (s *PaymentService) GetWalletRechargeRefundFeeSnapshot(id uint) (walletcontract.RechargeRefundFeeSnapshot, error) {
	recharge, payment, err := s.GetWalletRechargeDetail(id)
	if err != nil {
		return walletcontract.RechargeRefundFeeSnapshot{}, err
	}
	if payment != nil && payment.Status == constants.PaymentStatusSuccess &&
		payment.ProviderType != constants.PaymentProviderWallet && payment.FeePolicy == constants.PaymentFeePolicyMerchantAbsorbed &&
		strings.TrimSpace(payment.ExceptionCode) == "" && strings.EqualFold(payment.Currency, recharge.Currency) {
		return walletcontract.RechargeRefundFeeSnapshot{PaymentAmount: payment.Amount, PaymentFee: payment.FeeAmount}, nil
	}
	return walletcontract.RechargeRefundFeeSnapshot{}, nil
}
