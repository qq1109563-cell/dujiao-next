package app

import (
	"bytes"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStarsLocalOnly(t *testing.T) {
	dir := t.TempDir()
	token := strings.Repeat("a", 48)
	cred := filepath.Join(dir, "auth")
	socket := filepath.Join(dir, "shop.sock")
	path := filepath.Join(dir, "config")
	if err := os.WriteFile(cred, []byte(token), 0600); err != nil {
		t.Fatal(err)
	}
	config := `{"Socket":"` + filepath.ToSlash(socket) + `","CredentialFile":"` + filepath.ToSlash(cred) + `","Enabled":false}`
	if err := os.WriteFile(path, []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	s, err := newStarsService(path, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		token, method, path, body string
		status                    int
	}{
		{"", "POST", "/v1/checkout", "{}", 403}, {token, "GET", "/v1/checkout", "{}", 403},
		{token, "POST", "/other", "{}", 403}, {token, "POST", "/v1/checkout", `{"uid":-1}`, 400},
		{token, "POST", "/v1/checkout", `{"uid":47,"owner":true}`, 400},
		{token, "POST", "/v1/checkout", `{"uid":47}{}`, 400},
		{token, "POST", "/v1/checkout", `{"uid":47,"operation":"offer"}`, 200},
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(c.method, c.path, bytes.NewBufferString(c.body))
		req.Header.Set("Authorization", "Bearer "+c.token)
		s.ServeHTTP(rec, req)
		if rec.Code != c.status || rec.Header().Get("Cache-Control") != "no-store" || (c.status == 200 && !strings.Contains(rec.Body.String(), "closed")) {
			t.Errorf("unexpected response %d %s", rec.Code, rec.Body.String())
		}
	}
}

func TestStarsOffers(t *testing.T) {
	offer := starsOffer{Product: 7, SKU: 3, UnitStars: 15, UnitAmount: "9.99", Currency: "CNY", MaxQuantity: 3}
	cfg := starsConfig{Socket: filepath.Join(t.TempDir(), "shop.sock"), CredentialFile: filepath.Join(t.TempDir(), "auth"), Enabled: true, Offers: []starsOffer{offer}}
	if err := cfg.validate(); err != nil {
		t.Fatal(err)
	}
	q := starsRequest{Product: 7, SKU: 3, Quantity: 3, Stars: 45, Amount: "29.97", Currency: "CNY", Key: strings.Repeat("a", 32)}
	if !q.matches(offer) {
		t.Fatal("valid offer rejected")
	}
	for _, mutate := range []func(*starsRequest){
		func(a *starsRequest) { a.Amount = "29.96" },
		func(a *starsRequest) { a.Stars = 1 },
		func(a *starsRequest) { a.Quantity = 0 },
		func(a *starsRequest) { a.SKU++ },
		func(a *starsRequest) { a.Product++ },
		func(a *starsRequest) { a.Key = "bad" },
		func(a *starsRequest) { a.Currency = "XTR" },
	} {
		bad := q
		mutate(&bad)
		if bad.matches(offer) {
			t.Fatal("altered quote matched")
		}
	}
	cfg.Offers = append(cfg.Offers, offer)
	if cfg.validate() == nil {
		t.Fatal("duplicate product")
	}
	cfg.Offers = nil
	if cfg.validate() == nil {
		t.Fatal("empty active offers")
	}
}
