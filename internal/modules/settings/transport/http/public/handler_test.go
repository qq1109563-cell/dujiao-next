package publicconfighttp

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	reseller "github.com/dujiao-next/internal/modules/reseller/contract"
	"github.com/gin-gonic/gin"
)

type googleAuthPublicStub map[string]interface{}

func (s googleAuthPublicStub) PublicConfig() map[string]interface{} {
	return map[string]interface{}(s)
}

func TestResolveGoogleAuthPublicConfig(t *testing.T) {
	tests := []struct {
		name     string
		source   GoogleAuthPublic
		fallback GoogleAuthFallback
		want     map[string]interface{}
	}{
		{
			name:     "fallback enabled",
			fallback: GoogleAuthFallback{Enabled: true, ClientID: " fallback-client "},
			want:     map[string]interface{}{"enabled": true, "client_id": "fallback-client"},
		},
		{
			name:     "service overrides fallback",
			source:   googleAuthPublicStub{"enabled": true, "client_id": " runtime-client ", "unexpected": "private"},
			fallback: GoogleAuthFallback{Enabled: false, ClientID: "fallback-client"},
			want:     map[string]interface{}{"enabled": true, "client_id": "runtime-client"},
		},
		{
			name:     "missing client id fails closed",
			source:   googleAuthPublicStub{"enabled": true, "client_id": ""},
			fallback: GoogleAuthFallback{Enabled: true, ClientID: "fallback-client"},
			want:     map[string]interface{}{"enabled": false, "client_id": ""},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := resolveGoogleAuthPublicConfig(test.source, test.fallback); !reflect.DeepEqual(got, test.want) {
				t.Fatalf("public config = %#v, want %#v", got, test.want)
			}
		})
	}
}

type cachedSiteConfig struct {
	ConfigCache
	body string
}

func (cache cachedSiteConfig) CacheKey(*uint) string { return "fixture" }
func (cache cachedSiteConfig) GetJSON(_ context.Context, _ string, dest *map[string]interface{}) (bool, error) {
	return true, json.Unmarshal([]byte(cache.body), dest)
}

func TestPublicConfigCacheUsesCurrentMainHost(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := Handler{cache: cachedSiteConfig{body: `{"tenant":{"mode":"main","host":"localhost"},"brand":{"site_url":"https://store.test"}}`}}
	for _, host := range []string{"store.test", "www.store.test", "store.test"} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		req := httptest.NewRequest(http.MethodGet, "https://"+host+"/api/v1/public/config", nil)
		c.Request = req.WithContext(reseller.WithTenantContext(req.Context(), reseller.MainTenantContext(host)))
		h.GetConfig(c)
		var result struct {
			Data struct {
				Tenant map[string]string
				Brand  map[string]string
			}
		}
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		if w.Code != http.StatusOK || result.Data.Tenant["mode"] != "main" || result.Data.Tenant["host"] != host || result.Data.Brand["site_url"] != "https://store.test" {
			t.Fatalf("expected main host %q, got %v", host, result.Data)
		}
	}
}
