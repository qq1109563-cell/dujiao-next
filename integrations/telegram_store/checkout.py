"""Bot API checkout adapter. Only bind to trusted getUpdates events from the same bot."""

import http.client
import json
import logging
import re
import secrets
import socket
import sqlite3
import threading
import time
from decimal import Decimal
from html import escape
from pathlib import Path

from ledger import Ledger
from stars import (
    Quote,
    StarsError,
    check_precheckout,
    check_success,
    invoice,
    payload_key,
)

LOG = logging.getLogger("store.checkout")
STATES = {
    "pending": "待付款",
    "approved": "支付处理中",
    "received": "已收款，正在核对",
    "paid": "已付款，等待交付",
    "delivering": "正在交付",
    "delivered": "已交付",
    "expired": "已超时",
    "canceled": "已取消",
    "review": "请联系客服核对",
}


class Unavailable(Exception):
    """Transport failure. Retry reconciliation, never blindly retry a charge."""


class Rejected(Exception):
    pass


class LocalHTTP(http.client.HTTPConnection):
    def __init__(self, path, timeout):
        super().__init__("localhost", timeout=timeout)
        self.path = str(path)

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self.path)


class Store:
    def __init__(self, path, credential):
        self.path = path
        self.secret = Path(credential).read_text(encoding="ascii").strip()
        if not 32 <= len(self.secret) <= 256 or not self.secret.isprintable() or " " in self.secret:
            raise ValueError("Invalid local credential")

    def call(self, operation, **fields):
        conn = LocalHTTP(self.path, 2.5 if operation == "precheck" else 8)
        try:
            data = json.dumps(dict(Operation=operation, **fields)).encode()
            conn.request(
                "POST",
                "/v1/checkout",
                data,
                {"Content-Type": "application/json", "Authorization": "Bearer " + self.secret},
            )
            with conn.getresponse() as r:
                if r.status != 200:
                    raise Unavailable()
                obj = json.loads(r.read(262144))
            if not isinstance(obj, dict):
                raise Unavailable()
            if "error" in obj:
                raise Rejected(obj["error"])
            return obj
        except (OSError, http.client.HTTPException, ValueError):
            raise Unavailable() from None
        finally:
            conn.close()


def facts(row):
    q = row["q"]
    return {
        "UID": q.uid,
        "Product": q.product_id,
        "SKU": row["sku"],
        "Quantity": q.quantity,
        "Stars": q.quantity * q.unit_stars,
        "Amount": row["original"],
        "Currency": row["currency"],
        "Key": q.key,
        "Order": row["order_no"],
        "Charge": row["charge"],
    }


def button(text, value):
    return {"text": text, "callback_data": "x:" + value}


HISTORY = button("我的购买记录", "list:0")


def view(text, *rows):
    return {
        "text": text,
        "parse_mode": "HTML",
        "protect_content": True,
        "link_preview_options": {"is_disabled": True},
        "reply_markup": {"inline_keyboard": list(rows)},
    }


class Checkout:
    def __init__(self, tg, store, path, owner, terms_url):
        self.tg, self.store, self.owner = tg, store, owner
        self.ledger = Ledger(path)
        self.terms = terms_url
        self.drafts = {}
        self.worker = threading.Lock()

    def send(self, uid, payload):
        self.tg.call("sendMessage", {"chat_id": uid, **payload})

    def offer(self, uid, product):
        if self.store is None:
            raise Rejected("closed")
        offer = self.store.call("offer", UID=uid, Product=product.id)
        if product.sold_out or offer["UnitAmount"] != product.price:
            raise Rejected("unavailable")
        return offer

    def purchase_button(self, uid, product):
        if product.sold_out or self.store is None:
            return None
        try:
            offer = self.offer(uid, product)
        except (Unavailable, Rejected):
            return None
        return button(f"立即购买 · {offer['UnitStars']} ⭐", f"pick:{product.id}:1")

    def select(self, uid, product, quantity):
        offer = self.offer(uid, product)
        if not 1 <= quantity <= offer["MaxQuantity"]:
            raise Rejected("quantity")
        key = secrets.token_hex(16)
        now = time.monotonic()
        if len(self.drafts) >= 1000:
            self.drafts = {u: d for u, d in self.drafts.items() if d[0] > now}
            if len(self.drafts) >= 1000:
                raise Unavailable()
        self.drafts[uid] = (now + 120, key, product, quantity, offer)
        controls = []
        if quantity > 1:
            controls.append(button("− 1", f"pick:{product.id}:{quantity - 1}"))
        if quantity < offer["MaxQuantity"]:
            controls.append(button("+ 1", f"pick:{product.id}:{quantity + 1}"))
        rows = [controls] if controls else []
        total = quantity * offer["UnitStars"]
        return view(
            f"<b>确认购买</b>\n\n{escape(product.title)} × {quantity}\n{escape(product.description)}"
            f"\n\n应付 {total} ⭐ · Telegram Stars\n请核对地区、面值与数量。确认后将关联此 Telegram 账号并预占库存，付款成功后自动发卡。",
            *rows,
            [{"text": "查看服务条款", "url": self.terms}],
            [button("同意条款并生成账单", "buy:" + key)],
            [button("取消选择", "discard")],
        )

    def reserve(self, uid, key):
        draft = self.drafts.get(uid)
        if not draft or draft[0] <= time.monotonic() or draft[1] != key:
            raise Rejected("expired")
        _, _, p, n, offer = self.drafts.pop(uid)
        amount = format(Decimal(offer["UnitAmount"]) * n, ".2f")
        order = self.store.call(
            "reserve",
            UID=uid,
            Product=p.id,
            SKU=offer["SKU"],
            Quantity=n,
            Stars=n * offer["UnitStars"],
            Amount=amount,
            Currency=offer["Currency"],
            Key=key,
        )
        q = Quote(key, uid, p.id, p.title, n, offer["UnitStars"], order["expires"])
        row = {
            "q": q,
            "sku": offer["SKU"],
            "order_no": order["order"],
            "original": amount,
            "currency": offer["Currency"],
            "charge": "",
        }
        try:
            self.ledger.save(q, row["sku"], row["order_no"], amount, row["currency"])
        except Exception:
            self.store.call("cancel", **facts(row))
            raise
        # If Telegram times out, the invoice may still exist. Keep the reservation
        # and allow the same invoice to be requested again, never place a new order.
        return self.bill(row)

    def bill(self, row):
        q = row["q"]
        if not self.store or q.expires <= int(time.time()) + 30:
            raise Rejected("expired")
        if self.store.call("precheck", **facts(row)).get("status") != "pending_payment":
            raise Rejected("expired")
        try:
            self.tg.call("sendInvoice", invoice(q))
            note = "账单已生成，请在 Telegram 确认付款。"
        except Exception:  # noqa: BLE001 - a timeout may follow a successful invoice send
            note = "账单发送结果未知。请在购买记录中重新打开同一账单。"
        return view(
            f"{note}\n订单号 <code>{escape(row['order_no'])}</code>",
            [button("取消待付订单", "cancel:" + q.key)],
            [HISTORY],
        )

    def precheckout(self, query):
        if not isinstance(query, dict) or not isinstance(query.get("id"), str) or not query["id"]:
            return
        ok = False
        try:
            key = payload_key(query.get("invoice_payload"))
            uid = query["from"]["id"]
            row = self.ledger.get(key, uid)
            if self.store and row and row["status"] in ("pending", "approved"):
                check_precheckout(row["q"], query, int(time.time()))
                reply = self.store.call("precheck", **facts(row))
                if reply.get("status") == "pending_payment":
                    ok = self.ledger.approve(key, uid, query["id"], int(time.time()))
        except (KeyError, TypeError, ValueError, sqlite3.Error, Unavailable, Rejected):
            LOG.warning("Pre-checkout declined")
        answer = {"pre_checkout_query_id": query["id"], "ok": ok}
        if not ok:
            answer["error_message"] = "订单已失效，或金额、库存、付款账号不匹配。请查看购买记录。"
        self.tg.call("answerPreCheckoutQuery", answer)

    def receipt(self, message):
        # Record money before acknowledging the update or sending any Telegram message.
        payment = message.get("successful_payment") if isinstance(message, dict) else None
        if not isinstance(payment, dict):
            return
        key = ""
        try:
            key = payload_key(payment.get("invoice_payload"))
            uid = message["from"]["id"]
            row = self.ledger.get(key, uid)
            if not row:
                raise StarsError("Unknown quote")
            charge = check_success(row["q"], message)
        except (KeyError, TypeError, StarsError):
            self.ledger.record_issue(
                key, payment.get("telegram_payment_charge_id", ""), "unmatched_payment"
            )
            self.alert("收到无法匹配的 Stars 付款，请核对付款异常记录。")
            return
        state = self.ledger.receipt(key, uid, charge)
        if state == "review":
            self.review_notice(row)

    def alert(self, text):
        try:
            self.send(self.owner, view(text, [button("付款异常", "reviews")]))
        except Exception:  # noqa: BLE001 - notification errors must not erase a captured payment
            LOG.warning("Owner notification unavailable")

    def review_notice(self, row):
        self.alert(
            f"Stars 付款待核对 · <code>{escape(row['order_no'])}</code>。请核对实际交易和交付记录，勿重复发货。"
        )
        try:
            self.send(
                row["q"].uid,
                view(
                    "已收到付款信息，订单需要人工核对。请勿重复付款，发送 /paysupport 联系售后。",
                    [HISTORY],
                ),
            )
        except Exception:  # noqa: BLE001 - the order remains available in history
            LOG.warning("Buyer notification unavailable")

    def delivery(self, row):
        result = self.store.call("delivery", **facts(row))
        payload = result.get("delivery")
        if result.get("status") != "delivered" or not isinstance(payload, str) or not payload.strip():
            return None
        if len(payload.encode("utf-16-le")) > 7300:
            raise Rejected("oversized_delivery")
        return view(
            f"<b>已交付 · {escape(row['q'].title)}</b>\n订单号 <code>{escape(row['order_no'])}</code>"
            f"\n\n<code>{escape(payload)}</code>\n\n请妥善保管，切勿转发兑换码。",
            [HISTORY],
        )

    def process(self):
        if not self.worker.acquire(blocking=False):
            return
        try:
            self.ledger.sweep(int(time.time()))
            if self.store is None:
                return
            for row in self.ledger.work():
                q = row["q"]
                key = q.key
                state = row["status"]
                try:
                    if state == "received":
                        if self.store.call("settle", **facts(row)).get("status") != "paid":
                            raise Rejected("settlement")
                        if not self.ledger.transition(key, "received", "paid"):
                            continue
                        state = "paid"
                    if state == "delivering":
                        # A previous process may have sent the code just before a crash.
                        # Do not repeat that send. The buyer can always reopen the same order.
                        raise Rejected("delivery_uncertain")
                    card = self.delivery(row)
                    if not card:
                        if int(time.time()) > q.expires + 300:
                            raise Rejected("delivery_delayed")
                        continue
                    if self.ledger.transition(key, "paid", "delivering"):
                        state = "delivering"
                        try:
                            self.send(q.uid, card)
                        except Exception:  # noqa: BLE001 - do not resend after uncertain delivery
                            raise Rejected("delivery_uncertain") from None
                        self.ledger.transition(key, state, "delivered")
                except Unavailable:
                    continue
                except Rejected as exc:
                    if self.ledger.transition(key, state, "review", str(exc)):
                        self.review_notice(row)
        finally:
            self.worker.release()

    def run(self):
        while True:
            try:
                self.process()
            except Exception as exc:  # noqa: BLE001 - preserve the durable work queue on worker errors
                LOG.warning("Stars reconciliation paused (%s)", type(exc).__name__)
            time.sleep(3)

    def history(self, uid, page=0):
        self.ledger.sweep(int(time.time()))
        records = self.ledger.list(uid, page)
        rows = []
        for row in records:
            q = row["q"]
            rows.append(
                [button(f"{q.title[:24]} × {q.quantity} · {STATES[row['status']]}", "order:" + q.key)]
            )
        nav = []
        if page:
            nav.append(button("上一页", f"list:{page - 1}"))
        if len(records) == 5 and self.ledger.list(uid, page + 1):
            nav.append(button("下一页", f"list:{page + 1}"))
        if nav:
            rows.append(nav)
        text = "点击订单查看付款状态或重新取卡。" if records else "此账号暂无机器人购买记录。"
        return view(
            "<b>我的 Stars 订单</b>\n\n" + text,
            *rows,
            [{"text": "返回商品", "callback_data": "cards:0"}],
        )

    def route(self, uid, data, catalog):
        try:
            if data == "x:reviews" and uid == self.owner:
                orders = [
                    escape(r["order_no"]) + " · " + escape(r["reason"]) for r in self.ledger.reviews()
                ]
                issues = [
                    escape(i["key"][:12]) + " · " + escape(i["reason"]) for i in self.ledger.issues()
                ]
                return view(
                    "<b>Stars 付款异常</b>\n" + ("\n".join(orders + issues) or "暂无待核对记录。")
                )
            if data == "x:discard":
                self.drafts.pop(uid, None)
                return view("已取消选择，未创建订单。", [HISTORY])
            if m := re.fullmatch("x:list:([0-9]{1,7})", data):
                return self.history(uid, int(m[1]))
            if m := re.fullmatch("x:pick:([0-9]{1,18}):([0-9]{1,2})", data):
                p = next((p for p in catalog.snapshot(refresh=True).products if p.id == int(m[1])), None)
                if p:
                    return self.select(uid, p, int(m[2]))
            if m := re.fullmatch("x:buy:([0-9a-f]{32})", data):
                return self.reserve(uid, m[1])
            if m := re.fullmatch("x:(order|bill|cancel):([0-9a-f]{32})", data):
                op, key = m.groups()
                self.ledger.sweep(int(time.time()))
                row = self.ledger.get(key, uid)
                if row:
                    state = row["status"]
                    q = row["q"]
                    extra = []
                    if op == "cancel" and self.ledger.cancel(key, uid):
                        if self.store:
                            try:
                                self.store.call("cancel", **facts(row))
                            except (Rejected, Unavailable):
                                return view(
                                    "本账单已停止付款。商城未确认取消，库存将在超时后释放。", [HISTORY]
                                )
                        state = "canceled"
                    if state == "pending":
                        if op == "bill":
                            return self.bill(row)
                        extra = [
                            [button("重新发送账单", "bill:" + key), button("取消订单", "cancel:" + key)]
                        ]
                    if (
                        (
                            state == "delivered"
                            or (state == "review" and row["reason"] == "delivery_uncertain")
                        )
                        and row["charge"]
                        and self.store
                    ):
                        card = self.delivery(row)
                        if card:
                            return card
                    return view(
                        f"<b>{escape(q.title)}</b> × {q.quantity}\n订单号 <code>{escape(row['order_no'])}</code>"
                        f"\n{q.quantity * q.unit_stars} ⭐ · {STATES[state]}\n如需帮助，请发送 /paysupport。",
                        *extra,
                        [HISTORY],
                    )
        except (Rejected, StarsError):
            return view("当前无法购买或订单已失效。请核对库存和订单状态，勿重复付款。", [HISTORY])
        except Exception as exc:  # noqa: BLE001 - external catalog and bot adapters have distinct errors
            LOG.warning("Checkout unavailable (%s)", type(exc).__name__)
            return view("暂时无法连接商城，请先核对购买记录。", [HISTORY])
        return view("未找到此账号的有效订单或商品。", [HISTORY])
