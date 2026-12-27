"""Offline protocol fixtures only. No bot credentials, network or real orders."""

import unittest
from dataclasses import FrozenInstanceError, replace

from stars import (
    Quote,
    StarsError,
    check_precheckout,
    check_success,
    invoice,
    payload_key,
)


class StarsTests(unittest.TestCase):
    def setUp(self):
        self.q = Quote("ab" * 16, 2**40 + 1, 102, "示例 · 数字商品", 2, 17, 2000)
        self.actor = {"id": self.q.uid, "is_bot": False}
        common = {"invoice_payload": invoice(self.q)["payload"], "currency": "XTR", "total_amount": 34}
        self.query = {**common, "id": "query-1", "from": self.actor}
        self.payment = {
            **common,
            "telegram_payment_charge_id": "test-charge-1",
            "provider_payment_charge_id": "",
        }
        self.msg = {
            "from": self.actor,
            "chat": {"type": "private", "id": self.q.uid},
            "successful_payment": self.payment,
        }

    def test_invoice_is_private_one_time_and_opaque(self):
        with self.assertRaises(FrozenInstanceError):
            self.q.uid = 42
        body = invoice(self.q)
        self.assertEqual(body["chat_id"], self.q.uid)
        self.assertEqual(body["currency"], "XTR")
        self.assertEqual(body["provider_token"], "")
        self.assertIs(body["protect_content"], True)
        self.assertRegex(body["start_parameter"], r"^[a-zA-Z0-9_-]{1,64}$")
        self.assertEqual(body["prices"], [{"label": self.q.title, "amount": 34}])
        self.assertIs(type(body["prices"][0]["amount"]), int)
        self.assertNotIn("subscription_period", body)
        self.assertNotIn("max_tip_amount", body)
        self.assertIn("× 2", body["description"])
        self.assertEqual(payload_key(body["payload"]), self.q.key)
        self.assertLessEqual(len(body["payload"].encode()), 128)
        self.assertNotIn(str(self.q.uid), body["payload"])
        self.assertNotIn(self.q.title, body["payload"])

    def test_invoice_lengths_and_totals(self):
        for n in (1, 10000):
            body = invoice(replace(self.q, title="长标题" * 150, quantity=1, unit_stars=n))
            self.assertLessEqual(len(body["title"]), 32)
            self.assertLessEqual(len(body["description"]), 255)
            self.assertEqual(body["prices"][0]["amount"], n)
        for field, invalid in {
            "uid": (0, -1, True, "2", 2**52),
            "product_id": (0, True, 1.0),
            "key": (None, "a" * 31, "a" * 33, "Z" * 32, "A" * 32, "a" * 32 + "\n"),
            "title": (None, "  ", "a\0b"),
            "quantity": (0, -1, False, 1.0, 10001),
            "unit_stars": (0, -10, True, 0.5, "1", 5001),
            "expires": (0, False, None, -8),
        }.items():
            for value in invalid:
                with self.subTest(field=field, value=value), self.assertRaises(StarsError):
                    invoice(replace(self.q, **{field: value}))

    def test_payload_rejects_invalid_and_foreign_versions(self):
        text = self.query["invoice_payload"]
        for value in (
            None,
            [],
            4,
            "",
            text.encode(),
            self.q.key,
            " " + text,
            text + "\n",
            text.upper(),
            text[:-1],
            text.replace("v1", "v2"),
            text + ":2",
            "unknown:" + self.q.key,
        ):
            with self.subTest(payload=value), self.assertRaises(StarsError):
                payload_key(value)

    def test_precheckout_and_late_receipt(self):
        self.assertIsNone(check_precheckout(self.q, self.query, self.q.expires - 1))
        for now in (self.q.expires, self.q.expires + 10, 1.5, True, -1, None):
            with self.subTest(now=now), self.assertRaises(StarsError):
                check_precheckout(self.q, self.query, now)
        self.assertEqual(check_success(self.q, {**self.msg, "date": 5000}), "test-charge-1")
        self.assertEqual(check_success(self.q, self.msg), "test-charge-1")

    def test_precheckout_and_receipt_must_match(self):
        foreign = invoice(replace(self.q, key="cd" * 16))["payload"]
        for field, invalid in {
            "currency": (None, "CNY", "xtr"),
            "total_amount": (0, -34, 33, 35, 34.0, True, "34", None),
            "invoice_payload": (None, "", foreign),
            "is_recurring": (True, 1, "false"),
            "is_first_recurring": (True,),
            "subscription_expiration_date": (0, 5000),
            "subscription_period": (2592000,),
        }.items():
            for value in invalid:
                with self.subTest(field=field, value=value):
                    with self.assertRaises(StarsError):
                        check_precheckout(self.q, {**self.query, field: value}, 1)
                    with self.assertRaises(StarsError):
                        check_success(
                            self.q, {**self.msg, "successful_payment": {**self.payment, field: value}}
                        )
        for actor in (
            None,
            {},
            [],
            {"id": self.q.uid},
            {**self.actor, "is_bot": True},
            {**self.actor, "id": self.q.uid + 1},
            {**self.actor, "id": float(self.q.uid)},
        ):
            with self.subTest(actor=actor):
                with self.assertRaises(StarsError):
                    check_precheckout(self.q, {**self.query, "from": actor}, 1)
                with self.assertRaises(StarsError):
                    check_success(self.q, {**self.msg, "from": actor})

    def test_receipt_rejects_group_forwarding_and_refund(self):
        for patch in (
            {"chat": None},
            {"chat": {"type": "group", "id": self.q.uid}},
            {"chat": {"type": "private", "id": self.q.uid + 1}},
            {"chat": {"type": "private", "id": float(self.q.uid)}},
            {"forward_origin": {}},
            {"forward_date": 1},
            {"sender_chat": {}},
            {"via_bot": {}},
            {"refunded_payment": self.payment},
            {"successful_payment": None},
            {"successful_payment": []},
            {"successful_payment": {}},
        ):
            with self.subTest(patch=patch), self.assertRaises(StarsError):
                check_success(self.q, {**self.msg, **patch})

    def test_identifiers_and_missing_fields(self):
        for bad in ("", "  ", "a b", 123, True, None, "abc\n", "a\0bc"):
            with self.subTest(value=bad):
                with self.assertRaises(StarsError):
                    check_precheckout(self.q, {**self.query, "id": bad}, 1)
                receipt = {
                    **self.payment,
                    "telegram_payment_charge_id": bad,
                    "provider_payment_charge_id": "real-looking",
                }
                with self.assertRaises(StarsError):
                    check_success(self.q, {**self.msg, "successful_payment": receipt})
        for value in (None, {}, [], 1, True):
            with self.assertRaises(StarsError):
                check_precheckout(self.q, value, 1)
            with self.assertRaises(StarsError):
                check_success(self.q, value)


if __name__ == "__main__":
    unittest.main()
