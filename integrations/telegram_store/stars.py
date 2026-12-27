"""One-time Telegram Stars invoices for a trusted Bot API update stream.

The caller stores each quote under a fresh secrets.token_hex(16) key before
sending the invoice. It owns reservation checks, atomic charge ID deduplication,
late-payment reconciliation, and fulfillment. A pre-checkout is not a receipt.
"""

import re
from dataclasses import dataclass

# Local per-invoice policy. Telegram documents a separate cap for subscriptions.
MAX_STARS = 10_000
_PAYLOAD = re.compile(r"stars:v1:([0-9a-f]{32})")


class StarsError(ValueError):
    """Invalid quote or Telegram payment update. Never include buyer details."""


@dataclass(frozen=True)
class Quote:
    key: str
    uid: int
    product_id: int
    title: str
    quantity: int
    unit_stars: int
    expires: int


def payload_key(payload: str) -> str:
    match = _PAYLOAD.fullmatch(payload) if isinstance(payload, str) else None
    if not match:
        raise StarsError("Invalid invoice payload")
    return match[1]


def _amount(q: Quote) -> int:
    if (
        not isinstance(q, Quote)
        or not isinstance(q.key, str)
        or not re.fullmatch(r"[0-9a-f]{32}", q.key)
        or type(q.uid) is not int
        or not 0 < q.uid < 2**52
        or type(q.product_id) is not int
        or q.product_id <= 0
        or type(q.expires) is not int
        or q.expires <= 0
        or type(q.quantity) is not int
        or not 1 <= q.quantity <= MAX_STARS
        or type(q.unit_stars) is not int
        or not 1 <= q.unit_stars <= MAX_STARS
        or q.quantity * q.unit_stars > MAX_STARS
    ):
        raise StarsError("Invalid Stars quote")
    return q.quantity * q.unit_stars


def invoice(q: Quote) -> dict:
    """Build sendInvoice parameters. Only the stored buyer may pay this invoice."""
    total = _amount(q)
    name = " ".join(q.title.split()) if isinstance(q.title, str) else ""
    if not name or not name.isprintable():
        raise StarsError("Invalid invoice title")
    title = name[:32].rstrip()
    return {
        "chat_id": q.uid,
        "title": title,
        "description": f"{name[:210]} × {q.quantity}\n仅限本账号支付 · 一次性购买",
        "payload": "stars:v1:" + q.key,
        "provider_token": "",
        "currency": "XTR",
        "prices": [{"label": title, "amount": total}],
        # Even an unprotected copy should open the shop, never a shared Pay button.
        "start_parameter": "shop",
        "protect_content": True,
    }


def _identifier(value) -> bool:
    return (
        isinstance(value, str)
        and bool(value)
        and value.isprintable()
        and not any(c.isspace() for c in value)
    )


def _check(q: Quote, sender, payment) -> None:
    amount = _amount(q)
    if (
        not isinstance(sender, dict)
        or sender.get("is_bot") is not False
        or type(sender.get("id")) is not int
        or sender["id"] != q.uid
    ):
        raise StarsError("Unexpected payer")
    if (
        not isinstance(payment, dict)
        or payment.get("currency") != "XTR"
        or type(payment.get("total_amount")) is not int
        or payment["total_amount"] != amount
        or payload_key(payment.get("invoice_payload")) != q.key
    ):
        raise StarsError("Payment does not match invoice")
    if (
        payment.get("is_recurring", False) is not False
        or payment.get("is_first_recurring", False) is not False
        or "subscription_expiration_date" in payment
        or "subscription_period" in payment
    ):
        raise StarsError("Expected a one-time payment")


def check_precheckout(q: Quote, query: dict, now: int) -> None:
    """Validate a PreCheckoutQuery before authorizing the reserved order."""
    if not isinstance(query, dict) or not _identifier(query.get("id")):
        raise StarsError("Invalid pre-checkout query")
    _check(q, query.get("from"), query)
    if type(now) is not int or now < 0 or now >= q.expires:
        raise StarsError("Quote expired or invalid clock")


def check_success(q: Quote, message: dict) -> str:
    """Return the Telegram charge ID, even if settlement arrived after expiry."""
    if not isinstance(message, dict) or any(
        k in message
        for k in (
            "forward_origin",
            "forward_from",
            "forward_date",
            "sender_chat",
            "via_bot",
            "refunded_payment",
        )
    ):
        raise StarsError("Expected a direct payment message")
    payment = message.get("successful_payment")
    _check(q, message.get("from"), payment)
    chat = message.get("chat")
    if (
        not isinstance(chat, dict)
        or chat.get("type") != "private"
        or type(chat.get("id")) is not int
        or chat["id"] != q.uid
    ):
        raise StarsError("Unexpected payment chat")
    charge = payment.get("telegram_payment_charge_id")
    if not _identifier(charge):
        raise StarsError("Invalid Telegram charge ID")
    return charge
