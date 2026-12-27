package orderwiring

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/dujiao-next/internal/i18n"
	orderapp "github.com/dujiao-next/internal/modules/order/application"
	orderdomain "github.com/dujiao-next/internal/modules/order/domain"
	ordertransport "github.com/dujiao-next/internal/modules/order/transport/http"
	"github.com/dujiao-next/internal/platform/http/response"
	"github.com/gin-gonic/gin"
)

type quoteCheckoutRecorder struct {
	quote         *orderdomain.CheckoutQuote
	createErr     error
	created, paid int
}

func (r *quoteCheckoutRecorder) record(quote *orderdomain.CheckoutQuote) (*orderdomain.Order, error) {
	r.created++
	r.quote = quote
	if r.createErr != nil {
		return nil, mapOrderTransportError(r.createErr)
	}
	return &orderdomain.Order{ID: 1, OrderNo: "test-order"}, nil
}

func (r *quoteCheckoutRecorder) CreateOrder(input ordertransport.CreateOrderInput) (*orderdomain.Order, error) {
	return r.record(input.ExpectedQuote)
}

func (r *quoteCheckoutRecorder) CreateGuestOrder(input ordertransport.CreateGuestOrderInput) (*orderdomain.Order, error) {
	return r.record(input.ExpectedQuote)
}

func (r *quoteCheckoutRecorder) CreatePayment(ordertransport.CreatePaymentInput) (*ordertransport.CreatePaymentResult, error) {
	r.paid++
	return &ordertransport.CreatePaymentResult{}, nil
}

func TestCheckoutQuoteRequests(t *testing.T) {
	items := []ordertransport.OrderItemRequest{{ProductID: 1, SKUID: 2, Quantity: 1}}
	for _, guest := range []bool{false, true} {
		role := "member"
		var input any = ordertransport.CreateOrderAndPayRequest{Items: items, UseBalance: true}
		if guest {
			role = "guest"
			input = ordertransport.CreateGuestOrderAndPayRequest{Items: items, Email: "guest@example.invalid", OrderPassword: t.Name(), ChannelID: 5}
		}
		base, err := json.Marshal(input)
		if err != nil {
			t.Fatal(err)
		}
		call := func(t *testing.T, fields, lang string, createErr error) (*quoteCheckoutRecorder, response.Response) {
			t.Helper()
			body := string(base)
			if fields != "" {
				body = strings.TrimSuffix(body, "}") + "," + fields + "}"
			}
			recorder := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(recorder)
			c.Request = httptest.NewRequest(http.MethodPost, "/orders/create-and-pay", strings.NewReader(body))
			c.Request.Header.Set("X-Lang", lang)
			svc := &quoteCheckoutRecorder{createErr: createErr}
			h := ordertransport.NewCreateHandler(svc, nil, nil, svc)
			if guest {
				h.CreateGuestOrderAndPay(c)
			} else {
				c.Set("user_id", uint(3))
				h.CreateOrderAndPay(c)
			}
			var res response.Response
			if err := json.Unmarshal(recorder.Body.Bytes(), &res); err != nil {
				t.Fatal(err)
			}
			return svc, res
		}
		t.Run(role+"/legacy", func(t *testing.T) {
			svc, res := call(t, "", "zh-CN", nil)
			if res.StatusCode != 0 || svc.created != 1 || svc.paid != 1 || svc.quote != nil {
				t.Fatalf("legacy checkout: %+v, %+v", res, svc)
			}
		})
		for _, amount := range []string{"0.00", "1446.01", "999999999999999999.99"} {
			t.Run(role+"/"+amount, func(t *testing.T) {
				fields := fmt.Sprintf(`"expected_total_amount":%q,"expected_currency":"CNY"`, amount)
				svc, res := call(t, fields, "en-US", nil)
				if res.StatusCode != 0 || svc.created != 1 || svc.paid != 1 || svc.quote == nil || svc.quote.TotalAmount.String() != amount || svc.quote.Currency != "CNY" {
					t.Fatalf("confirmed checkout: %+v, %+v", res, svc)
				}
			})
		}
		for _, lang := range []string{"zh-CN", "zh-TW", "en-US"} {
			t.Run(role+"/changed/"+lang, func(t *testing.T) {
				svc, res := call(t, `"expected_total_amount":"1446.00","expected_currency":"CNY"`, lang, fmt.Errorf("checkout: %w", orderapp.ErrOrderQuoteChanged))
				if res.StatusCode != response.CodeBadRequest || res.Msg != i18n.T(lang, "error.order_quote_changed") || svc.created != 1 || svc.paid != 0 {
					t.Fatalf("stale checkout: %+v, %+v", res, svc)
				}
			})
		}
		for name, fields := range map[string]string{
			"amount-only":     `"expected_total_amount":"1446.00"`,
			"currency-only":   `"expected_currency":"CNY"`,
			"nulls":           `"expected_total_amount":null,"expected_currency":null`,
			"empty":           `"expected_total_amount":"","expected_currency":""`,
			"fractional-cent": `"expected_total_amount":"1446.001","expected_currency":"CNY"`,
			"number":          `"expected_total_amount":1446.00,"expected_currency":"CNY"`,
			"exponent":        `"expected_total_amount":"1e10","expected_currency":"CNY"`,
			"negative":        `"expected_total_amount":"-1.00","expected_currency":"CNY"`,
			"overflow":        `"expected_total_amount":"1000000000000000000.00","expected_currency":"CNY"`,
			"noncanonical":    `"expected_total_amount":"01446.00","expected_currency":"CNY"`,
			"currency-case":   `"expected_total_amount":"1446.00","expected_currency":"cny"`,
			"currency-length": `"expected_total_amount":"1446.00","expected_currency":"CNY "`,
		} {
			t.Run(role+"/invalid/"+name, func(t *testing.T) {
				svc, res := call(t, fields, "zh-CN", nil)
				if res.StatusCode != response.CodeBadRequest || res.Msg != i18n.T("zh-CN", "error.order_quote_invalid") || svc.created != 0 || svc.paid != 0 {
					t.Fatalf("invalid checkout: %+v, %+v", res, svc)
				}
			})
		}
	}
}
