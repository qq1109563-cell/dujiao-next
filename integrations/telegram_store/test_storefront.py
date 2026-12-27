import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from checkout import Checkout
from run import dispatch
from storefront import Storefront
from test_checkout import BUYER, NOW, OTHER, OWNER, FakeStore


class StorefrontTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        clock = patch("checkout.time.time", return_value=NOW)
        clock.start()
        self.addCleanup(clock.stop)
        self.tg = Mock()
        self.catalog = Mock()
        self.product = SimpleNamespace(
            id=7,
            title="Fixture",
            price="9.99",
            description="Fixture",
            sold_out=False,
            url="https://shop.example/products/fixture",
        )
        self.catalog.snapshot.return_value.products = [self.product]
        self.store = FakeStore()
        self.co = Checkout(
            self.tg, self.store, Path(tmp.name) / "test.sqlite3", OWNER, "https://shop.example/terms"
        )
        self.bot = Storefront(self.co, self.catalog)

    def press(self, action, uid=BUYER):
        user = {"id": uid, "is_bot": False}
        message = {"chat": {"type": "private", "id": uid}, "from": user, "text": action}
        if action.startswith("/"):
            update = {"message": message}
        else:
            update = {
                "callback_query": {"from": user, "id": "example", "message": message, "data": action}
            }
        dispatch(self.bot, update, "https://shop.example/about")
        return self.tg.call.call_args.args[1]

    def test_full_bot_api_shape_and_purchase_history(self):
        self.press("/start")
        detail = self.press("item:7")
        button = detail["reply_markup"]["inline_keyboard"][0][0]
        self.assertEqual(button["callback_data"], "x:pick:7:1")
        preview = self.press(button["callback_data"])
        self.assertIn("15 ⭐", preview["text"])
        buy = next(
            b["callback_data"]
            for r in preview["reply_markup"]["inline_keyboard"]
            for b in r
            if b.get("callback_data", "").startswith("x:buy:")
        )
        self.press(buy)
        q = self.co.ledger.list(BUYER)[0]["q"]
        bill = next(c.args[1] for c in self.tg.call.call_args_list if c.args[0] == "sendInvoice")
        actor = {"id": BUYER, "is_bot": False}
        data = {"currency": "XTR", "total_amount": 15, "invoice_payload": bill["payload"]}
        dispatch(self.bot, {"pre_checkout_query": {**data, "id": "q", "from": actor}}, "")
        self.assertTrue(self.tg.call.call_args.args[1]["ok"])
        payment = {
            "message": {
                "from": actor,
                "chat": {"type": "private", "id": BUYER},
                "successful_payment": dict(data, telegram_payment_charge_id="demo-only"),
            }
        }
        dispatch(self.bot, payment, "")
        self.co.process()
        self.assertEqual(self.co.ledger.get(q.key, BUYER)["status"], "delivered")
        self.assertIn("已交付", str(self.press("/orders")))
        self.assertNotIn("已交付", str(self.press("/orders", OTHER)))
        self.assertNotIn("fixture-only", str(self.press("x:order:" + q.key, OTHER)))
        self.assertIn("fixture-only", str(self.press("x:order:" + q.key)))
        self.assertIn("售后", str(self.press("/paysupport")))
        dispatch(
            self.bot,
            {"message": {"refunded_payment": dict(data, telegram_payment_charge_id="demo-only")}},
            "",
        )
        self.assertEqual(self.co.ledger.get(q.key, BUYER)["reason"], "refund_notice")
        self.assertNotIn("fixture-only", str(self.press("x:order:" + q.key)))

    def test_closed_and_group(self):
        self.co.store = None
        self.assertNotIn("x:pick:", str(self.press("item:7")))
        self.assertNotIn("x:reviews", str(self.press("/admin")))
        self.assertIn("付款异常", str(self.press("/admin", OWNER)))
        self.tg.reset_mock()
        dispatch(
            self.bot,
            {
                "message": {
                    "from": {"id": BUYER, "is_bot": False},
                    "chat": {"type": "group", "id": -5},
                    "text": "/orders",
                }
            },
            "",
        )
        self.tg.call.assert_not_called()

    def test_payment_storage_failure_propagates_before_ack(self):
        self.co.ledger.record_issue = Mock(side_effect=OSError("unavailable"))
        with self.assertRaises(OSError):
            self.bot.payment({"message": {"successful_payment": {"currency": "XTR"}}})
