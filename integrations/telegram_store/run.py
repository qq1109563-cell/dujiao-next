"""Small, standalone example for the checkout adapter. Do not share a bot poller."""

import http.client
import json
import logging
import os
import re
import time
from dataclasses import dataclass
from decimal import Decimal
from html import escape
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit

from checkout import HISTORY, view
from storefront import Storefront

LOG = logging.getLogger("store.bot")


@dataclass(frozen=True)
class Product:
    id: int
    title: str
    description: str
    price: str
    sold_out: bool
    url: str


class Catalog:
    def __init__(self, site):
        self.site = site

    def snapshot(self, refresh=False):
        conn = http.client.HTTPSConnection(urlsplit(self.site).netloc, timeout=4)
        try:
            conn.request("GET", "/api/v1/public/products?page_size=40")
            with conn.getresponse() as response:
                if response.status != 200:
                    raise ValueError("Catalog unavailable")
                data = json.loads(response.read(2 * 1024 * 1024), parse_float=Decimal)
        finally:
            conn.close()
        if data.get("status_code") != 0:
            raise ValueError("Catalog unavailable")
        rows = []
        for p in data["data"]:
            slug = p.get("slug", "")
            if p.get("fulfillment_type") != "auto" or not re.fullmatch(r"[a-zA-Z0-9_-]{1,200}", slug):
                continue
            title = p.get("title") or {}
            title = title.get("zh-CN") or title.get("en-US") or slug
            sold = p.get("is_sold_out") is not False or p.get("stock_status") not in (
                "in_stock",
                "low_stock",
            )
            rows.append(
                Product(
                    p["id"],
                    str(title)[:80],
                    "请核对商品规格和适用地区。",
                    format(Decimal(p["price_amount"]), ".2f"),
                    sold,
                    self.site + "/products/" + slug,
                )
            )
        return SimpleNamespace(products=rows)


class Telegram:
    def __init__(self, token):
        if not re.fullmatch(r"[0-9]+:[a-zA-Z0-9_-]{25,90}", token):
            raise ValueError("Invalid Telegram credential")
        self.token = token

    def call(self, method, payload=None):
        conn = http.client.HTTPSConnection(
            "api.telegram.org", timeout=35 if method == "getUpdates" else 6
        )
        try:
            body = json.dumps(payload or {}).encode()
            conn.request(
                "POST", "/bot" + self.token + "/" + method, body, {"Content-Type": "application/json"}
            )
            with conn.getresponse() as r:
                result = json.loads(r.read(4 * 1024 * 1024))
                if not result["ok"]:
                    if r.status in (401, 409):
                        raise SystemExit("Check bot credentials and competing updates consumers")
                    raise RuntimeError("Telegram request failed")
                return result["result"]
        finally:
            conn.close()


def dispatch(app, update, support):
    if app.payment(update):
        return
    query = update.get("callback_query") or {}
    msg = (query or update).get("message") or {}
    actor = (query or msg).get("from") or {}
    chat = msg.get("chat") or {}
    uid = actor.get("id")
    if (
        type(uid) is not int
        or not 0 < uid < 2**52
        or actor.get("is_bot") is not False
        or chat.get("id") != uid
        or chat.get("type") != "private"
        or any(
            k in msg
            for k in ("forward_origin", "forward_from", "forward_date", "sender_chat", "via_bot")
        )
    ):
        return
    if query:
        try:
            app.checkout.tg.call("answerCallbackQuery", {"callback_query_id": query["id"]})
        except (OSError, RuntimeError, http.client.HTTPException, ValueError, KeyError):
            LOG.warning("Callback acknowledgment unavailable")
        action = query.get("data", "")
    else:
        text = msg.get("text", "").strip()
        action = {
            "/orders": "x:list:0",
            "/start orders": "x:list:0",
            "/paysupport": "support",
            "/help": "support",
            "/terms": "terms",
            "/admin": "x:reviews",
        }.get(text, "cards:0")
    if app.handle(uid, action):
        return
    if action == "support":
        reply = view(
            "付款或交付问题请联系售后，提供订单号即可。请勿发送密码或兑换码。",
            [{"text": "联系售后", "url": support}],
            [HISTORY],
        )
    elif action == "terms":
        reply = view("请在下单前阅读服务条款。", [{"text": "服务条款", "url": app.checkout.terms}])
    else:
        try:
            products = app.catalog.snapshot().products
            if m := re.fullmatch(r"item:([0-9]{1,18})", action):
                p = next(p for p in products if p.id == int(m[1]))
                reply = view(
                    "<b>" + escape(p.title) + "</b>\n" + ("已售罄" if p.sold_out else "有货"),
                    [{"text": "商品说明", "url": p.url}],
                    [{"text": "返回商品", "callback_data": "cards:0"}],
                )
                reply = app.extend(uid, action, reply)
            else:
                rows = [
                    [
                        {
                            "text": p.title[:35] + (" · 已售罄" if p.sold_out else ""),
                            "callback_data": f"item:{p.id}",
                        }
                    ]
                    for p in products
                ]
                reply = view(
                    "选择商品查看库存和 Stars 售价。" if rows else "暂时没有商品。", *rows, [HISTORY]
                )
        except (
            OSError,
            RuntimeError,
            http.client.HTTPException,
            ValueError,
            KeyError,
            TypeError,
            StopIteration,
        ):
            reply = view("商品暂时不可用，请稍后重试。", [HISTORY])
    app.checkout.send(uid, reply)


def main():
    os.umask(0o077)
    state = Path(os.environ["STATE_DIRECTORY"])
    site = os.environ["STORE_URL"].rstrip("/")
    if not re.fullmatch(r"https://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?", site):
        raise ValueError("STORE_URL must be an HTTPS origin")
    tg = Telegram(Path(os.environ["TELEGRAM_TOKEN_FILE"]).read_text().strip())
    if tg.call("getWebhookInfo").get("url"):
        raise SystemExit("Existing webhook detected")
    app = Storefront.start(tg, Catalog(site), state, int(os.environ["STORE_OWNER_ID"]), site)
    cursor = state / "updates"
    while True:
        try:
            offset = (
                int(cursor.read_text())
                if cursor.exists() and time.time() - cursor.stat().st_mtime < 604800
                else 0
            )
            updates = tg.call(
                "getUpdates",
                {
                    "offset": offset,
                    "timeout": 20,
                    "limit": 10,
                    "allowed_updates": ["pre_checkout_query", "message", "callback_query"],
                },
            )
            for update in updates:
                try:
                    dispatch(app, update, site + "/about")
                except Exception as exc:
                    if "successful_payment" in (update.get("message") or {}) or "refunded_payment" in (
                        update.get("message") or {}
                    ):
                        raise
                    LOG.warning("Request failed (%s)", type(exc).__name__)
                pending = state / "updates.tmp"
                pending.write_text(str(update["update_id"] + 1))
                pending.replace(cursor)
        except Exception as exc:  # noqa: BLE001 - keep the cursor before failed receipt writes
            LOG.warning("Retrying poll (%s)", type(exc).__name__)
            time.sleep(3)


if __name__ == "__main__":
    main()
