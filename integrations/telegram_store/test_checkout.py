"""Exercise the bot adapter and real temporary ledger, without a store or Telegram connection."""

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from checkout import Checkout, Rejected, Unavailable
from stars import payload_key

BUYER, OTHER, OWNER, NOW = 17, 19, 41, 1_900_000_000
CODE = "fixture-only <A&B>"
CHARGE = "fixture-payment-1"
DIAGNOSTIC = "private diagnostic for a simulated timeout"


def buttons(view):
    return [btn for row in view["reply_markup"]["inline_keyboard"] for btn in row]


def callbacks(view):
    return [b["callback_data"] for b in buttons(view) if "callback_data" in b]


class FakeStore:
    """Responses match the local Stars service. Only settle marks an order paid."""

    def __init__(self):
        self.offer = {
            "Product": 7,
            "SKU": 3,
            "UnitStars": 15,
            "UnitAmount": "9.99",
            "Currency": "CNY",
            "MaxQuantity": 3,
        }
        self.calls = []
        self.paid = {}
        self.pending = True
        self.shipped = True
        self.faults = {}
        self.lose_settlement_response = False

    def requests(self, op):
        return [fields for name, fields in self.calls if name == op]

    def call(self, op, **fields):
        self.calls.append((op, fields))
        if op in self.faults:
            raise self.faults.pop(op)
        if op == "offer":
            return self.offer.copy()
        if op == "reserve":
            return {"order": "ORDER-" + str(len(self.requests("reserve"))), "expires": NOW + 600}
        if op == "precheck":
            return {"status": "pending_payment" if self.pending else "canceled"}
        if op == "cancel":
            return {"status": "canceled"}
        if op == "settle":
            prior = self.paid.setdefault(fields["Order"], fields)
            if prior != fields:
                raise Rejected("conflict")
            if self.lose_settlement_response:
                self.lose_settlement_response = False
                raise Unavailable(DIAGNOSTIC)
            return {"status": "paid"}
        if op == "delivery":
            if self.paid.get(fields["Order"]) != fields:
                raise Rejected("not_paid")
            return {"status": "delivered", "delivery": CODE} if self.shipped else {"status": "paid"}
        raise AssertionError("Unexpected store operation")


class CheckoutTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "checkout.sqlite3"
        clock = patch("checkout.time.time", return_value=NOW)
        self.now = clock.start()
        self.addCleanup(clock.stop)
        self.tg = Mock()
        self.store = FakeStore()
        self.catalog = Mock()
        self.p = SimpleNamespace(
            id=7, title="Demo <gift>", price="9.99", description="A & B", sold_out=False
        )
        self.catalog.snapshot.return_value.products = (self.p,)
        self.start()

    def start(self):
        self.checkout = Checkout(self.tg, self.store, self.path, OWNER, "https://example.invalid/terms")

    def route(self, data, uid=BUYER):
        response = self.checkout.route(uid, data, self.catalog)
        self.assertIs(response["protect_content"], True)
        self.assertNotIn(DIAGNOSTIC, str(response))
        self.assertTrue(all(0 < len(cb.encode()) <= 64 for cb in callbacks(response)))
        return response

    def sent(self, operation):
        return [c.args[1] for c in self.tg.call.call_args_list if c.args[0] == operation]

    def draft(self, qty=1, uid=BUYER):
        selection = self.route(f"x:pick:7:{qty}", uid)
        return next(cb for cb in callbacks(selection) if cb.startswith("x:buy:"))

    def place(self, qty=1, uid=BUYER):
        command = self.draft(qty, uid)
        self.route(command, uid)
        bill = self.sent("sendInvoice")[-1]
        self.key = payload_key(bill["payload"])
        self.assertEqual(command, "x:buy:" + self.key)
        self.assertEqual(bill["chat_id"], uid)
        self.assertEqual(bill["prices"][0]["amount"], 15 * qty)
        actor = {"id": uid, "is_bot": False}
        payment = {
            "currency": bill["currency"],
            "total_amount": bill["prices"][0]["amount"],
            "invoice_payload": bill["payload"],
        }
        self.query = {**payment, "from": actor, "id": "query-" + self.key}
        self.message = {
            "chat": {"type": "private", "id": uid},
            "from": actor,
            "successful_payment": {**payment, "telegram_payment_charge_id": CHARGE},
        }
        return self.key

    def answer(self, **changed):
        query = {**self.query, **changed}
        self.checkout.precheckout(query)
        response = self.sent("answerPreCheckoutQuery")[-1]
        self.assertEqual(response["pre_checkout_query_id"], query["id"])
        self.assertEqual("error_message" in response, not response["ok"])
        self.assertNotIn(DIAGNOSTIC, str(response))
        return response["ok"]

    def status(self):
        return self.checkout.ledger.get(self.key, BUYER)["status"]

    def receive(self):
        self.place()
        self.assertTrue(self.answer())
        self.checkout.receipt(self.message)
        self.assertEqual(self.status(), "received")

    def test_quantity_selection_replacement_discard_expiry_and_replay(self):
        buy = self.checkout.purchase_button(BUYER, self.p)
        pick = self.route(buy["callback_data"])
        self.assertIn("Demo &lt;gift&gt;", pick["text"])
        self.assertIn("A &amp; B", pick["text"])
        self.assertIn("x:pick:7:2", callbacks(pick))
        self.assertIn(self.checkout.terms, [b.get("url") for b in buttons(pick)])
        old = next(c for c in callbacks(pick) if c.startswith("x:buy:"))
        current = self.draft(2)
        self.route(old)
        self.route("x:discard")
        self.route(current)
        with patch("checkout.time.monotonic", return_value=200) as clock:
            expired = self.draft()
            clock.return_value = 320
            self.route(expired)
        self.assertFalse(self.store.requests("reserve"))
        self.assertFalse(self.sent("sendInvoice"))
        key = self.place(3)
        self.route("x:buy:" + key)
        self.assertEqual(len(self.sent("sendInvoice")), 1)
        self.assertEqual(
            self.store.requests("reserve"),
            [
                {
                    "UID": BUYER,
                    "Product": 7,
                    "SKU": 3,
                    "Quantity": 3,
                    "Stars": 45,
                    "Amount": "29.97",
                    "Currency": "CNY",
                    "Key": key,
                }
            ],
        )
        self.assertEqual(self.status(), "pending")
        self.assertFalse(self.store.requests("settle"))

    def test_hidden_or_unavailable_products_and_disabled_reissue(self):
        self.p.sold_out = True
        self.assertIsNone(self.checkout.purchase_button(BUYER, self.p))
        self.route("x:pick:7:1")
        self.p.sold_out = False
        self.p.price = "1.00"
        self.assertIsNone(self.checkout.purchase_button(BUYER, self.p))
        self.route("x:pick:7:1")
        self.p.price = "9.99"
        for error in (Rejected("closed"), Unavailable(DIAGNOSTIC)):
            self.store.faults["offer"] = error
            self.assertIsNone(self.checkout.purchase_button(BUYER, self.p))
        for target in ("x:pick:7:0", "x:pick:7:4", "x:pick:111:1", "x:pick:7:1?amount=0"):
            self.assertFalse(any(c.startswith("x:buy:") for c in callbacks(self.route(target))))
        self.assertFalse(self.store.requests("reserve"))
        key = self.place()
        self.checkout.store = None
        self.assertIsNone(self.checkout.purchase_button(BUYER, self.p))
        self.route("x:pick:7:1")
        self.route("x:bill:" + key)
        self.assertFalse(self.answer())
        self.assertEqual(len(self.sent("sendInvoice")), 1)
        self.assertEqual(self.status(), "pending")

    def test_cancellation_and_late_payment(self):
        key = self.place()
        self.route("x:cancel:" + key)
        self.route("x:cancel:" + key)
        self.assertEqual(len(self.store.requests("cancel")), 1)
        self.assertEqual(self.status(), "canceled")
        self.assertFalse(self.answer())
        self.checkout.receipt(self.message)
        self.checkout.process()
        self.assertEqual(self.status(), "review")
        self.assertFalse(self.store.requests("settle"))
        self.assertFalse(self.store.requests("delivery"))
        self.assertIn("ORDER-1", self.route("x:reviews", OWNER)["text"])
        self.assertNotIn("ORDER-1", self.route("x:reviews")["text"])

    def test_abort_local_ledger_failure_and_lost_cancellation_confirmation(self):
        with patch.object(self.checkout.ledger, "save", side_effect=OSError(DIAGNOSTIC)):
            with self.assertLogs("store.checkout", "WARNING") as logs:
                self.route(self.draft())
            self.assertNotIn(DIAGNOSTIC, str(logs.output))
        self.assertEqual(len(self.store.requests("cancel")), 1)
        self.assertFalse(self.sent("sendInvoice"))
        self.assertFalse(self.checkout.ledger.list(BUYER))
        self.place()
        self.store.faults["cancel"] = Unavailable(DIAGNOSTIC)
        self.route("x:cancel:" + self.key)
        self.assertEqual(self.status(), "canceled")
        self.assertFalse(self.answer())

    def test_unknown_invoice_outcome_reuses_same_order_and_rechecks_stock(self):
        self.tg.call.side_effect = TimeoutError(DIAGNOSTIC)
        key = self.place()
        self.tg.call.side_effect = None
        self.start()
        self.store.pending = False
        self.route("x:bill:" + key)
        self.assertEqual(len(self.sent("sendInvoice")), 1)
        self.store.pending = True
        self.route("x:bill:" + key)
        first, second = self.sent("sendInvoice")
        self.assertEqual(first, second)
        self.assertEqual(len(self.store.requests("reserve")), 1)
        self.assertEqual(len(self.store.requests("precheck")), 3)
        self.now.return_value = NOW + 601
        self.route("x:bill:" + key)
        self.assertEqual(len(self.sent("sendInvoice")), 2)
        self.assertEqual(self.status(), "expired")

    def test_precheckout_declines_mismatch_and_stale_stock_before_approval(self):
        key = self.place()
        with self.assertLogs("store.checkout", "WARNING") as logs:
            for changed in (
                {"currency": "USD"},
                {"total_amount": 14},
                {"total_amount": 15.0},
                {"invoice_payload": "malformed"},
                {"from": {"id": OTHER, "is_bot": False}},
                {"from": {"id": BUYER, "is_bot": True}},
            ):
                self.assertFalse(self.answer(**changed))
            self.store.faults["precheck"] = Unavailable(DIAGNOSTIC)
            self.assertFalse(self.answer())
        self.assertNotIn(DIAGNOSTIC, str(logs.output))
        self.store.pending = False
        self.assertFalse(self.answer())
        self.assertEqual(self.status(), "pending")
        self.store.pending = True
        self.assertTrue(self.answer())
        self.assertTrue(self.answer())
        self.assertFalse(self.answer(id="unrelated"))
        self.route("x:cancel:" + key)
        self.assertEqual(self.status(), "approved")
        self.assertFalse(self.store.requests("cancel"))
        self.checkout.process()
        self.assertFalse(self.store.requests("settle"))
        self.assertFalse(self.sent("sendMessage"))

    def test_wrong_receipt_currency_payer_amount_and_invalid_updates(self):
        self.place()
        self.assertTrue(self.answer())
        for update in (None, {}, {"successful_payment": None}, {"successful_payment": []}):
            self.checkout.receipt(update)
            self.checkout.precheckout(update)
        for i, change in enumerate(
            (
                {"currency": "CNY"},
                {"total_amount": 150},
                {"is_recurring": True},
                {"invoice_payload": "unknown"},
            )
        ):
            payment = {
                **self.message["successful_payment"],
                **change,
                "telegram_payment_charge_id": f"unmatched-{i}",
            }
            self.checkout.receipt({**self.message, "successful_payment": payment})
        self.checkout.receipt({**self.message, "from": {"id": OTHER, "is_bot": False}})
        self.assertEqual(self.status(), "approved")
        self.assertEqual(len(self.checkout.ledger.issues()), 5)
        self.assertTrue(all(m["chat_id"] == OWNER for m in self.sent("sendMessage")))
        self.assertNotIn(CHARGE, str(self.sent("sendMessage")))
        self.checkout.process()
        self.assertFalse(self.store.requests("settle"))
        self.assertFalse(self.store.requests("delivery"))

    def test_out_of_order_or_expired_payment_never_ships(self):
        self.place()
        self.checkout.receipt(self.message)
        self.assertFalse(self.answer())
        self.assertEqual(self.status(), "review")
        self.place()
        self.assertTrue(self.answer())
        self.now.return_value = NOW + 600
        self.checkout.process()
        self.assertEqual(self.status(), "expired")
        self.message["successful_payment"]["telegram_payment_charge_id"] = "fixture-late"
        self.checkout.receipt(self.message)
        self.assertEqual(self.status(), "review")
        self.checkout.process()
        self.assertFalse(self.store.requests("settle"))
        self.assertFalse(self.store.requests("delivery"))

    def test_success_replay_privacy_and_buyer_retrieval(self):
        self.receive()
        self.checkout.receipt(self.message)
        self.assertFalse(self.store.requests("settle"))
        self.start()
        self.checkout.process()
        self.checkout.receipt(self.message)
        self.checkout.process()
        self.assertEqual(self.status(), "delivered")
        self.assertEqual(len(self.store.requests("settle")), 1)
        self.assertEqual(self.store.requests("settle"), self.store.requests("delivery"))
        self.assertEqual(self.store.requests("settle")[0]["Charge"], CHARGE)
        (delivered,) = self.sent("sendMessage")
        self.assertEqual(delivered["chat_id"], BUYER)
        self.assertIs(delivered["protect_content"], True)
        self.assertIn("fixture-only &lt;A&amp;B&gt;", delivered["text"])
        self.assertNotIn(CHARGE, delivered["text"])
        history = self.route("x:list:0")
        self.assertIn("x:order:" + self.key, callbacks(history))
        self.assertNotIn("fixture-only", str(history))
        self.assertNotIn(self.key, str(self.route("x:list:0", OTHER)))
        for op in ("order", "cancel", "bill"):
            for uid in (OTHER, OWNER):
                response = self.route("x:" + op + ":" + self.key, uid)
                self.assertNotIn("fixture-only", str(response))
                self.assertNotIn("ORDER-1", str(response))
        self.assertEqual(len(self.store.requests("delivery")), 1)
        self.assertEqual(self.route("x:order:" + self.key)["text"], delivered["text"])
        self.assertEqual(len(self.store.requests("delivery")), 2)
        self.assertEqual(len(self.store.requests("settle")), 1)
        self.assertNotIn(b"fixture-only", self.path.read_bytes())
        self.store.faults["delivery"] = Rejected("not_paid")
        self.assertNotIn("fixture-only", str(self.route("x:order:" + self.key)))

    def test_temporary_settlement_and_fulfillment_failures_recover(self):
        self.receive()
        self.store.lose_settlement_response = True
        self.checkout.process()
        self.assertEqual(self.status(), "received")
        self.assertFalse(self.store.requests("delivery"))
        self.start()
        self.store.faults["delivery"] = Unavailable(DIAGNOSTIC)
        self.checkout.process()
        self.assertEqual(self.status(), "paid")
        first, second = self.store.requests("settle")
        self.assertEqual(first, second)
        self.assertEqual(len(self.store.paid), 1)
        self.store.shipped = False
        self.checkout.process()
        self.assertEqual(self.status(), "paid")
        self.assertFalse(self.sent("sendMessage"))
        self.store.shipped = True
        self.checkout.process()
        self.assertEqual(self.status(), "delivered")
        self.assertEqual(len(self.store.requests("settle")), 2)
        self.assertEqual(len(self.sent("sendMessage")), 1)

    def test_uncertain_telegram_delivery_never_auto_repeats(self):
        self.receive()
        self.tg.call.side_effect = [TimeoutError(DIAGNOSTIC), True, True]
        self.checkout.process()
        self.assertEqual(self.status(), "review")
        self.tg.call.side_effect = None
        self.start()
        self.checkout.process()
        self.assertEqual(len(self.store.requests("delivery")), 1)
        messages = self.sent("sendMessage")
        self.assertEqual([m["chat_id"] for m in messages if "fixture-only" in m["text"]], [BUYER])
        self.assertNotIn(DIAGNOSTIC, str(messages))
        self.assertIn("fixture-only", self.route("x:order:" + self.key)["text"])
        self.assertNotIn("fixture-only", str(self.route("x:reviews", OWNER)))
        self.assertEqual(len(self.store.requests("settle")), 1)

    def test_process_crash_in_delivery_and_rejected_settlement(self):
        self.receive()
        self.store.shipped = False
        self.checkout.process()
        self.assertTrue(self.checkout.ledger.transition(self.key, "paid", "delivering"))
        self.start()
        self.store.shipped = True
        self.checkout.process()
        self.assertEqual(self.status(), "review")
        self.assertNotIn("fixture-only", str(self.sent("sendMessage")))
        self.assertIn("fixture-only", self.route("x:order:" + self.key)["text"])
        self.place()
        self.assertTrue(self.answer())
        self.message["successful_payment"]["telegram_payment_charge_id"] = "fixture-payment-2"
        self.checkout.receipt(self.message)
        self.store.faults["settle"] = Rejected("review")
        self.checkout.process()
        self.assertEqual(self.status(), "review")
        self.assertNotIn("fixture-only", str(self.route("x:order:" + self.key)))
        self.assertNotIn("fixture-only", str(self.sent("sendMessage")))

    def test_page_scoped_to_buyer_and_draft_cannot_be_claimed(self):
        for _ in range(6):
            self.place()
        other = self.draft(uid=OTHER)
        self.route(other, BUYER)
        self.assertFalse(self.checkout.ledger.list(OTHER))
        self.route(other, OTHER)
        self.assertEqual(len(self.checkout.ledger.list(OTHER)), 1)
        first = callbacks(self.route("x:list:0"))
        self.assertIn("x:list:1", first)
        second = callbacks(self.route("x:list:1"))
        self.assertIn("x:list:0", second)
        self.assertEqual(sum(btn.startswith("x:order:") for btn in second), 1)
        self.assertNotIn(other.split(":")[-1], str(first + second))


if __name__ == "__main__":
    unittest.main()
