"""Customer-side hooks for a single trusted Telegram Bot API long poller."""

import os
import re
import threading
from pathlib import Path

from checkout import HISTORY, Checkout, Store, button
from stars import StarsError, payload_key


class Storefront:
    def __init__(self, checkout, catalog):
        self.checkout, self.catalog = checkout, catalog

    @classmethod
    def start(cls, tg, catalog, state, owner, store_url):
        address = os.environ.get("DUJIAO_STARS_SOCKET")
        secret_path = os.environ.get("DUJIAO_STARS_CREDENTIAL")
        if bool(address) != bool(secret_path):
            raise ValueError("Configure both local checkout settings")
        store = Store(address, secret_path) if address else None
        checkout = Checkout(
            tg, store, Path(state) / "stars.sqlite3", owner, store_url.rstrip("/") + "/terms"
        )
        threading.Thread(target=checkout.run, daemon=True).start()
        return cls(checkout, catalog)

    def payment(self, update):
        # Run before chat rate limiting or text filtering. A failed durable write
        # must propagate so the poller cannot acknowledge a lost payment.
        if "pre_checkout_query" in update:
            self.checkout.precheckout(update["pre_checkout_query"])
            return True
        message = update.get("message") or {}
        if "successful_payment" in message:
            self.checkout.receipt(message)
            return True
        if "refunded_payment" in message:
            record = message["refunded_payment"]
            if (
                isinstance(record, dict)
                and record.get("currency") == "XTR"
                and not any(
                    k in message
                    for k in ("forward_origin", "forward_from", "forward_date", "via_bot", "sender_chat")
                )
            ):
                try:
                    key = payload_key(record.get("invoice_payload"))
                except StarsError:
                    key = ""
                self.checkout.ledger.refund_notice(key, record.get("telegram_payment_charge_id", ""))
                self.checkout.alert("收到 Stars 退款通知，请核对商城订单与交付记录。")
            return True
        return False

    def handle(self, uid, route, indirect=False):
        if not isinstance(route, str) or not route.startswith("x:"):
            return False
        if not indirect and type(uid) is int and 0 < uid < 2**52:
            self.checkout.send(uid, self.checkout.route(uid, route, self.catalog))
        return True

    def extend(self, uid, route, payload):
        """Extend a fresh Telegram payload without mutating cached views."""
        rows = list(payload["reply_markup"]["inline_keyboard"])
        if route == "orders":
            rows.insert(0, [HISTORY])
        elif route == "owner:home" and uid == self.checkout.owner:
            rows.append([button("Stars 付款异常", "reviews")])
        elif re.fullmatch(r"(item|check|face):[0-9]{1,20}", route):
            # Match the exact displayed product, never a title or an amount.
            links = {b.get("url") for row in rows for b in row if "url" in b}
            if not links:
                return payload
            try:
                product = next((p for p in self.catalog.snapshot().products if p.url in links), None)
                if product is None:
                    return payload
                buy = self.checkout.purchase_button(uid, product)
            except Exception:  # noqa: BLE001 - catalog adapter failure must hide the purchase action
                return payload
            if buy:
                rows.insert(0, [buy])
            elif not product.sold_out:
                payload = {**payload, "text": payload["text"] + "\n\n该商品暂未开放 Stars 购买。"}
            rows.append([HISTORY])
        return {**payload, "reply_markup": {"inline_keyboard": rows}}
