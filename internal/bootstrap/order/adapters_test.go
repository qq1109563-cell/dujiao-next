package orderwiring

import (
	"errors"
	"fmt"
	"testing"

	cardsecretapp "github.com/dujiao-next/internal/modules/cardsecret/application"
	orderapp "github.com/dujiao-next/internal/modules/order/application"
	ordertransport "github.com/dujiao-next/internal/modules/order/transport/http"
)

func TestMapOrderTransportErrorCardSecretInsufficient(t *testing.T) {
	// 会员和游客共用卡密模块的缺货标识，错误文案相同并不代表标识相同。
	sameMessage := errors.New(orderapp.ErrCardSecretInsufficient.Error())
	for _, tc := range []struct {
		name   string
		source error
		target error
	}{
		{"card stock", orderapp.ErrCardSecretInsufficient, cardsecretapp.ErrInsufficient},
		{"wrapped card stock", fmt.Errorf("reserve: %w", orderapp.ErrCardSecretInsufficient), cardsecretapp.ErrInsufficient},
		{"manual stock", orderapp.ErrManualStockInsufficient, ordertransport.ErrManualStockInsufficient},
		{"same message only", sameMessage, sameMessage},
		{"other failure", orderapp.ErrOrderCreateFailed, orderapp.ErrOrderCreateFailed},
		{"success", nil, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := mapOrderTransportError(tc.source)
			if !errors.Is(got, tc.target) {
				t.Fatalf("mapped error = %v, want errors.Is(_, %v)", got, tc.target)
			}
			if tc.target != cardsecretapp.ErrInsufficient && errors.Is(got, cardsecretapp.ErrInsufficient) {
				t.Fatalf("unexpected card stock error for %v", tc.source)
			}
		})
	}
}
