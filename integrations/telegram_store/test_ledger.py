"""Offline durability and concurrency tests for one-time Stars orders."""

import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
from pathlib import Path

from ledger import Ledger
from stars import Quote, StarsError


def race(*calls):
    gate = threading.Barrier(len(calls), timeout=5)

    def invoke(fn):
        gate.wait()
        return fn()

    with ThreadPoolExecutor(max_workers=len(calls)) as pool:
        return list(pool.map(invoke, calls))


class LedgerTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "quotes.sqlite3"
        self.db = Ledger(self.path)
        self.q = self.save(1)

    def save(self, i, uid=123):
        q = Quote(f"{i:032x}", uid, 18, "Test gift", 1, 80, 1000)
        self.db.save(q, 9, f"ORDER_{i}", "60.00", "CNY")
        return q

    def approve(self, q):
        self.assertTrue(self.db.approve(q.key, q.uid, "query-" + q.key, q.expires - 1))

    def test_backlog_rotates_even_if_old_deliveries_are_unavailable(self):
        for i in range(1, 22):
            q = self.q if i == 1 else self.save(i)
            self.approve(q)
            self.db.receipt(q.key, q.uid, "charge-" + q.key)
        first = {r["q"].key for r in self.db.work()}
        second = {r["q"].key for r in self.db.work()}
        self.assertEqual(len(first | second), 21)

    def test_save_and_get_buyer_isolation_and_paging(self):
        q = self.q
        self.assertEqual(
            self.db.get(q.key, q.uid),
            {
                "q": q,
                "sku": 9,
                "order_no": "ORDER_1",
                "original": "60.00",
                "currency": "CNY",
                "status": "pending",
                "charge": "",
                "reason": "",
            },
        )
        self.assertIsNone(self.db.get(q.key, q.uid + 1))
        self.assertIsNone(self.db.get(q.key, str(q.uid)))
        for i in range(2, 9):
            self.save(i)
        self.save(9, uid=124)
        self.assertEqual(
            [v["order_no"] for v in self.db.list(q.uid)], [f"ORDER_{i}" for i in (8, 7, 6, 5, 4)]
        )
        self.assertEqual(
            [v["order_no"] for v in self.db.list(q.uid, 1)], [f"ORDER_{i}" for i in (3, 2, 1)]
        )
        self.assertFalse(self.db.list(q.uid, 2))
        self.assertFalse(self.db.list(q.uid, -1))
        self.assertFalse(self.db.list(True))

    def test_idempotent_save_never_resets_approval(self):
        q = self.q
        self.approve(q)
        self.db.save(q, 9, "ORDER_1", "60.00", "CNY")
        self.assertEqual(self.db.get(q.key, q.uid)["status"], "approved")
        for changed in (replace(q, uid=q.uid + 1), replace(q, key="f" * 32), replace(q, unit_stars=9)):
            with self.assertRaises(StarsError):
                self.db.save(changed, 9, "ORDER_1", "60.00", "CNY")
        with self.assertRaises(StarsError):
            self.db.save(q, 9, "OTHER", "60.00", "CNY")

    def test_authorization_and_expiry_boundary(self):
        q, other = self.q, self.save(2)
        for uid, token, now in [
            (True, "t", 30),
            (q.uid + 1, "t", 1),
            (q.uid, "", 1),
            (q.uid, "t", 1000),
            (q.uid, "t", True),
            (q.uid, "t", 1001),
        ]:
            self.assertFalse(self.db.approve(q.key, uid, token, now))
        self.assertFalse(self.db.cancel(q.key, q.uid + 1))
        self.assertTrue(self.db.approve(q.key, q.uid, "t", 999))
        self.assertTrue(self.db.approve(q.key, q.uid, "t", 999))
        self.assertFalse(self.db.approve(q.key, q.uid, "other", 999))
        self.assertFalse(self.db.approve(q.key, q.uid, "t", 1000))
        self.assertFalse(self.db.approve(other.key, other.uid, "t", 999))
        self.assertFalse(self.db.cancel(q.key, q.uid))
        self.assertTrue(self.db.cancel(other.key, other.uid))
        self.assertFalse(self.db.approve(other.key, other.uid, "t2", 999))
        self.assertEqual(self.db.receipt(other.key, other.uid, "late"), "review")
        self.assertEqual(self.db.reviews()[0]["reason"], "receipt_after_canceled")

    def test_sweep_does_not_expire_captured_funds(self):
        q = self.q
        approved, captured = self.save(2), self.save(3)
        self.approve(approved)
        self.approve(captured)
        self.assertEqual(self.db.receipt(captured.key, captured.uid, "mine"), "received")
        self.assertEqual(self.db.sweep(999), 0)
        self.assertEqual(self.db.sweep(1000), 2)
        self.assertEqual(self.db.sweep(1001), 0)
        for item in (q, approved):
            self.assertEqual(self.db.get(item.key, item.uid)["status"], "expired")
            self.assertEqual(self.db.receipt(item.key, item.uid, "late" + item.key), "review")
        self.assertEqual(len(self.db.reviews()), 2)
        self.assertEqual(len(self.db.reviews(1)), 1)
        self.assertEqual([r["q"] for r in self.db.work()], [captured])
        self.assertFalse(self.db.work(-1))
        self.assertFalse(self.db.transition(captured.key, "received", "expired"))

    def test_only_authorized_transitions_survive_restart(self):
        q = self.q
        self.assertFalse(self.db.transition(q.key, "pending", "approved"))
        self.approve(q)
        self.assertFalse(self.db.transition(q.key, "approved", "received"))
        self.assertEqual(self.db.receipt(q.key, q.uid, "paid-1"), "received")
        self.assertFalse(self.db.approve(q.key, q.uid, "query-" + q.key, 999))
        for before, after in [("received", "paid"), ("paid", "delivering"), ("delivering", "delivered")]:
            self.db = Ledger(self.path)
            self.assertEqual(self.db.work()[0]["status"], before)
            self.assertTrue(self.db.transition(q.key, before, after))
            self.assertFalse(self.db.transition(q.key, before, after))
            self.assertEqual(self.db.receipt(q.key, q.uid, "paid-1"), after)
            self.assertEqual(self.db.receipt(q.key, q.uid, "paid-2"), "review")
        self.assertEqual(len(self.db.issues()), 1)
        self.assertEqual(self.db.issues()[0]["charge"], "paid-2")
        self.assertFalse(self.db.transition(q.key, "delivered", "review"))
        self.assertEqual(self.db.get(q.key, q.uid)["charge"], "paid-1")
        self.assertFalse(self.db.work())
        self.assertFalse(self.db.reviews())

    def test_mismatch_and_unclaimed_charges_are_quarantined(self):
        q = self.q
        self.approve(q)
        bad = [(q.key, q.uid + 1, "wrong"), ("other", q.uid, "not-found"), (q.key, True, "bogus")]
        for key, uid, charge in bad:
            self.assertEqual(self.db.receipt(key, uid, charge), "review")
            self.assertEqual(self.db.receipt(q.key, q.uid, charge), "review")
        self.db.record_issue(q.key, "hold", "bad_metadata")
        self.db = Ledger(self.path)
        self.assertEqual(self.db.receipt(q.key, q.uid, "hold"), "review")
        self.assertFalse(self.db.work())
        self.assertEqual(self.db.get(q.key, q.uid)["charge"], "")
        self.assertEqual(self.db.receipt(q.key, q.uid, "genuine"), "received")
        self.assertTrue(self.db.transition(q.key, "received", "review", "verify_total"))
        self.assertEqual(self.db.reviews()[0]["reason"], "verify_total")
        self.assertEqual(self.db.receipt(q.key, q.uid, "genuine"), "review")
        self.assertFalse(self.db.work())

    def test_review_transitions_and_issue_fields(self):
        q = self.q
        self.assertEqual(self.db.receipt(q.key, q.uid, "premature"), "review")
        self.assertEqual(self.db.reviews()[0]["charge"], "premature")
        for i, status in enumerate(("pending", "approved"), 2):
            item = self.save(i)
            if status == "approved":
                self.approve(item)
            self.assertTrue(self.db.transition(item.key, status, "expired"))
        for i in range(12):
            self.db.record_issue(q.key, f"notice-{i}", "unexpected detail redacted!")
        issues = self.db.issues()
        self.assertEqual(len(issues), 10)
        self.assertEqual(issues[0], {"key": q.key, "charge": "notice-11", "reason": "unspecified"})
        self.assertNotIn("unexpected detail", str(issues))

    def test_payment_and_delivery_races(self):
        one, two = self.q, self.save(2)
        responses = race(
            *(lambda idx=i: self.db.approve(one.key, one.uid, str(idx), 23) for i in range(5))
        )
        self.assertEqual(sum(responses), 1)
        self.approve(two)
        claims = race(
            *(lambda item=q: self.db.receipt(item.key, item.uid, "shared") for q in (one, two))
        )
        self.assertCountEqual(claims, ["received", "review"])
        owner = self.db.work()[0]["q"]
        self.assertEqual(len(self.db.work()), 1)
        self.assertEqual(self.db.issues()[0]["reason"], "charge_conflict")
        replies = race(*(lambda: self.db.transition(owner.key, "received", "paid") for _ in range(5)))
        self.assertEqual(sum(replies), 1)
        replies = race(*(lambda: self.db.receipt(owner.key, owner.uid, "shared") for _ in range(5)))
        self.assertEqual(set(replies), {"paid"})

    def test_different_charges_for_one_order_and_sweep_race(self):
        q = self.q
        self.approve(q)
        results = race(*(lambda idx=i: self.db.receipt(q.key, q.uid, f"C{idx}") for i in range(3)))
        self.assertCountEqual(results, ["received", "review", "review"])
        self.assertEqual(len(self.db.issues()), 2)
        q = self.save(2)
        self.approve(q)
        expired, status = race(
            lambda: self.db.sweep(1000), lambda: self.db.receipt(q.key, q.uid, "race")
        )
        self.assertIn((expired, status), [(0, "received"), (1, "review")])
        self.assertEqual(self.db.get(q.key, q.uid)["charge"], "race")

    def test_unrelated_database_rejected(self):
        other = self.path.with_name("shop.sqlite3")
        with closing(sqlite3.connect(other)) as db:
            db.execute("CREATE TABLE orders(id INTEGER)")
        original = other.read_bytes()
        with self.assertRaises(StarsError):
            Ledger(other)
        self.assertEqual(original, other.read_bytes())
        self.db.path = other
        with self.assertRaises(StarsError):
            self.db.sweep(10)
        self.assertEqual(original, other.read_bytes())


if __name__ == "__main__":
    unittest.main()
