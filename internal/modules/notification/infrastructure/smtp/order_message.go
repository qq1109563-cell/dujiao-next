package smtp

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"html/template"
	"io"
	"mime"
	"mime/multipart"
	"net/textproto"
	"net/url"
	"strings"

	"github.com/dujiao-next/internal/i18n"
	notificationcontract "github.com/dujiao-next/internal/modules/notification/contract"
	"github.com/dujiao-next/internal/telegramidentity"
)

// Keep the administrator's rendered message as the sole source of order details.
// Nothing from the order is put into the button URL or an external image request.
func orderLink(site string, guest bool) string {
	u, err := url.Parse(strings.TrimSpace(site))
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || strings.Contains(site, "\\") {
		return ""
	}
	u.RawQuery = ""
	u.ForceQuery = false
	u.Fragment = ""
	u.RawFragment = ""
	u.RawPath = ""
	if guest {
		u.Path = strings.TrimRight(u.Path, "/") + "/guest/orders"
	}
	return u.String()
}

func (s *Service) sendOrderMessage(to, subject, body string, input notificationcontract.OrderStatusEmailInput, locale string) error {
	if telegramidentity.IsPlaceholderEmail(to) {
		return nil
	}
	from, addr, err := s.prepareSMTPEnvelope(to, input.MailBrand.FromName)
	if err != nil {
		return err
	}
	msg, err := buildOrderMessage(from, to, subject, body, input, locale)
	if err != nil {
		return err
	}
	return s.sendSMTPMessage(addr, to, []byte(msg))
}

func buildOrderMessage(from, to, subject, body string, input notificationcontract.OrderStatusEmailInput, locale string) (string, error) {
	attachment := input.AttachmentName != "" && input.AttachmentContent != ""
	reply := input.MailBrand.ReplyTo
	if strings.TrimSpace(input.SiteName) != "MXS Store" {
		if attachment {
			return buildEmailMessageWithAttachment(from, to, subject, body, input.AttachmentName, input.AttachmentContent, reply), nil
		}
		return buildEmailMessage(from, to, subject, body, reply), nil
	}
	lang := normalizeLocale(locale)
	action := "email.order_status.store_link"
	if input.IsGuest {
		action = "email.order_status.guest_link"
	}
	var markup bytes.Buffer
	err := orderHTML.Execute(&markup, struct{ Lang, Subject, Body, Link, Action, Privacy string }{lang, subject, body, orderLink(input.SiteURL, input.IsGuest), i18n.T(lang, action), i18n.T(lang, "email.order_status.privacy")})
	if err != nil {
		return "", err
	}
	var buf bytes.Buffer
	writeStandardHeaders(&buf, from, to, subject, reply)
	if attachment {
		mixed := multipart.NewWriter(&buf)
		fmt.Fprintf(&buf, "Content-Type: multipart/mixed; boundary=%q\r\n\r\n", mixed.Boundary())
		var alternative bytes.Buffer
		parts := multipart.NewWriter(&alternative)
		if err := writeOrderParts(parts, body, markup.String()); err != nil {
			return "", err
		}
		target, err := mixed.CreatePart(textproto.MIMEHeader{"Content-Type": {mime.FormatMediaType("multipart/alternative", map[string]string{"boundary": parts.Boundary()})}})
		if err != nil {
			return "", err
		}
		if _, err = alternative.WriteTo(target); err != nil {
			return "", err
		}
		fields := textproto.MIMEHeader{"Content-Type": {"text/plain; charset=UTF-8"}, "Content-Disposition": {mime.FormatMediaType("attachment", map[string]string{"filename": input.AttachmentName})}}
		if err = writeMailPart(mixed, fields, input.AttachmentContent); err != nil {
			return "", err
		}
		if err = mixed.Close(); err != nil {
			return "", err
		}
	} else {
		parts := multipart.NewWriter(&buf)
		fmt.Fprintf(&buf, "Content-Type: multipart/alternative; boundary=%q\r\n\r\n", parts.Boundary())
		if err := writeOrderParts(parts, body, markup.String()); err != nil {
			return "", err
		}
	}
	return buf.String(), nil
}

func writeOrderParts(parts *multipart.Writer, plain, htmlBody string) error {
	for _, p := range []struct{ kind, body string }{{"text/plain", plain}, {"text/html", htmlBody}} {
		if err := writeMailPart(parts, textproto.MIMEHeader{"Content-Type": {p.kind + "; charset=UTF-8"}}, p.body); err != nil {
			return err
		}
	}
	return parts.Close()
}

func writeMailPart(w *multipart.Writer, headers textproto.MIMEHeader, value string) error {
	headers.Set("Content-Transfer-Encoding", "base64")
	part, err := w.CreatePart(headers)
	if err != nil {
		return err
	}
	encoded := base64.StdEncoding.EncodeToString([]byte(value))
	// RFC 2045 line length also applies to attachments.
	for len(encoded) > 76 {
		if _, err := io.WriteString(part, encoded[:76]+"\r\n"); err != nil {
			return err
		}
		encoded = encoded[76:]
	}
	_, err = io.WriteString(part, encoded)
	return err
}

var orderHTML = template.Must(template.New("order").Parse(`<!doctype html><html lang="{{.Lang}}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f5f5f7;color:#1d1d1f;font:16px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td style="padding:26px 12px">
<div style="max-width:560px;margin:auto"><div style="font-weight:650;font-size:19px;padding:0 4px 18px"><span style="display:inline-block;color:#fff;background:#7042d7;border-radius:10px;text-align:center;width:34px;line-height:34px;margin-right:9px">M</span>MXS Store</div>
<div style="background:white;border-radius:22px;padding:28px 22px;overflow-wrap:anywhere;word-break:break-word">
<h1 style="font-size:23px;line-height:1.4;letter-spacing:-.5px;margin:0 0 22px">{{.Subject}}</h1>
<div style="border-top:1px solid #e6e6eb;padding-top:20px;white-space:pre-wrap;overflow-wrap:anywhere">{{.Body}}</div>
{{if .Link}}<p style="margin:24px 0 0"><a href="{{.Link}}" style="display:inline-block;background:#1d1d1f;color:#fff;text-decoration:none;font-size:15px;font-weight:600;padding:11px 24px;border-radius:32px">{{.Action}}</a></p>{{end}}</div>
<p style="color:#5a5a64;font-size:13px;padding:0 6px;margin:18px 0">{{.Privacy}}</p></div>
</td></tr></table></body></html>`))
