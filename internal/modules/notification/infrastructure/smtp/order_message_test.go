package smtp

import (
	"encoding/base64"
	"io"
	"mime"
	"mime/multipart"
	"net/mail"
	"strings"
	"testing"

	notificationcontract "github.com/dujiao-next/internal/modules/notification/contract"
)

func TestMXSOrderMailPreservesTextAndOptionalAttachment(t *testing.T) {
	for _, tc := range []struct {
		lang, browser     string
		guest, attachment bool
	}{
		{"zh-CN", "游客查单", true, false}, {"en-US", "Visit store", false, true}, {"zh-TW", "訪客查單", true, true},
	} {
		input := notificationcontract.OrderStatusEmailInput{SiteName: "MXS Store", SiteURL: "https://shop.example/?tracking=ignore#fragment", IsGuest: tc.guest}
		if tc.attachment {
			input.AttachmentName = "order_sample_delivery.txt"
			input.AttachmentContent = "SYNTHETIC-INVALID-ONLY"
		}
		original := "A <b>literal</b> & value\n" + strings.Repeat("一", 420) + "\nEnd"
		raw, err := buildOrderMessage("store@example.invalid", "guest@example.invalid", "Example <subject>", original, input, tc.lang)
		if err != nil {
			t.Fatal(err)
		}
		for _, line := range strings.Split(raw, "\r\n") {
			if len(line) > 998 {
				t.Fatal("excessively long message line")
			}
		}
		msg, err := mail.ReadMessage(strings.NewReader(raw))
		if err != nil {
			t.Fatal(err)
		}
		parse := func(contentType string, body io.Reader, want string) *multipart.Reader {
			t.Helper()
			typ, params, err := mime.ParseMediaType(contentType)
			if err != nil || typ != want || params["boundary"] == "" {
				t.Fatalf("invalid %s: %s", want, contentType)
			}
			return multipart.NewReader(body, params["boundary"])
		}
		part := func(m *multipart.Reader) *multipart.Part {
			t.Helper()
			p, err := m.NextPart()
			if err != nil {
				t.Fatal(err)
			}
			return p
		}
		read := func(p *multipart.Part) string {
			t.Helper()
			if p.Header.Get("Content-Transfer-Encoding") != "base64" {
				t.Fatal("bad encoding")
			}
			data, err := io.ReadAll(base64.NewDecoder(base64.StdEncoding, p))
			if err != nil {
				t.Fatal(err)
			}
			return string(data)
		}
		var outer, alternatives *multipart.Reader
		if tc.attachment {
			outer = parse(msg.Header.Get("Content-Type"), msg.Body, "multipart/mixed")
			first := part(outer)
			alternatives = parse(first.Header.Get("Content-Type"), first, "multipart/alternative")
		} else {
			alternatives = parse(msg.Header.Get("Content-Type"), msg.Body, "multipart/alternative")
		}
		plain := part(alternatives)
		if !strings.HasPrefix(plain.Header.Get("Content-Type"), "text/plain") || read(plain) != original {
			t.Fatal("plain text was changed")
		}
		html := part(alternatives)
		markup := read(html)
		if !strings.HasPrefix(html.Header.Get("Content-Type"), "text/html") || !strings.Contains(markup, "&lt;b&gt;literal&lt;/b&gt;") || strings.Contains(markup, "<subject>") || !strings.Contains(markup, tc.browser) || strings.Contains(markup, "tracking=ignore") || strings.Contains(markup, "SYNTHETIC-INVALID-ONLY") {
			t.Fatal("check branded HTML and escaped copy")
		}
		if strings.Contains(markup, "/guest/orders") != tc.guest {
			t.Fatal("wrong audience for order lookup")
		}
		if _, err = alternatives.NextPart(); err != io.EOF {
			t.Fatal("extra alternative")
		}
		if outer != nil {
			attached := part(outer)
			if attached.FileName() != input.AttachmentName || read(attached) != input.AttachmentContent {
				t.Fatal("wrong attachment")
			}
			if _, err = outer.NextPart(); err != io.EOF {
				t.Fatal("extra attachment")
			}
		}
	}
}

func TestOrderMailRetainsOtherBrandsAndOmitsUnusableLinks(t *testing.T) {
	input := notificationcontract.OrderStatusEmailInput{SiteName: "Another store", SiteURL: "https://shop.example"}
	raw, err := buildOrderMessage("from@example.invalid", "to@example.invalid", "Example", "Body", input, "en-US")
	if err != nil || !strings.Contains(raw, "Content-Type: text/plain") || !strings.HasSuffix(raw, "Body") {
		t.Fatal("non-MXS message changed")
	}
	for _, link := range []string{"", "https://", "//example.org", "javascript:alert(1)", "http://shop.example", "https://user@shop.example"} {
		if orderLink(link, true) != "" {
			t.Errorf("bad order link accepted: %q", link)
		}
	}
}
