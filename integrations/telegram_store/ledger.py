"""One-time Stars orders. Use a dedicated, private SQLite file.

Commit receipt() before external settlement. Each external effect still needs
its own stable idempotency key. No card contents or chat messages belong here.
"""

from __future__ import annotations

import re
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from stars import Quote, StarsError, invoice

_APP_ID = 0x5447584C
_ALLOWED = {
    "pending": {"expired", "review"},
    "approved": {"expired", "review"},
    "received": {"paid", "review"},
    "paid": {"delivering", "review"},
    "delivering": {"delivered", "review"},
}
_SCHEMA = (
    """CREATE TABLE IF NOT EXISTS stars_orders(
        seq INTEGER PRIMARY KEY, key TEXT UNIQUE NOT NULL, uid INTEGER NOT NULL,
        product_id INTEGER NOT NULL, title TEXT NOT NULL, quantity INTEGER NOT NULL,
        unit_stars INTEGER NOT NULL, expires INTEGER NOT NULL, sku INTEGER NOT NULL,
        order_no TEXT UNIQUE NOT NULL, original TEXT NOT NULL, currency TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending', query_id TEXT UNIQUE, charge TEXT UNIQUE,
        reason TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL
    )""",
    "CREATE INDEX IF NOT EXISTS stars_by_buyer ON stars_orders(uid,seq)",
    "CREATE INDEX IF NOT EXISTS stars_by_status ON stars_orders(status,changed)",
    "CREATE INDEX IF NOT EXISTS stars_expiry ON stars_orders(expires) WHERE charge IS NULL",
    """CREATE TABLE IF NOT EXISTS stars_issues(
        seq INTEGER PRIMARY KEY, key TEXT NOT NULL, charge TEXT NOT NULL,
        reason TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(charge,key,reason)
    )""",
)


def _uid(value):
    return type(value) is int and 0 < value < 2**52


def _identifier(value):
    return (
        isinstance(value, str)
        and bool(value)
        and value.isprintable()
        and not any(c.isspace() for c in value)
    )


def _reason(code):
    if isinstance(code, str) and re.fullmatch(r"[a-zA-Z0-9_.:-]{1,64}", code):
        return code
    return "unspecified"


def _order(row):
    if row is None:
        return None
    quote = Quote(
        row["key"],
        row["uid"],
        row["product_id"],
        row["title"],
        row["quantity"],
        row["unit_stars"],
        row["expires"],
    )
    return {
        "q": quote,
        "sku": row["sku"],
        "order_no": row["order_no"],
        "original": row["original"],
        "currency": row["currency"],
        "status": row["status"],
        "charge": row["charge"] or "",
        "reason": row["reason"],
    }


def _issue(db, key, charge, reason):
    # Unmatched payments also quarantine their charge IDs against future claims.
    key = key if isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9_.:-]{1,128}", key) else ""
    charge = charge if _identifier(charge) else ""
    db.execute(
        "INSERT OR IGNORE INTO stars_issues(key,charge,reason,created) VALUES(?,?,?,?)",
        (key, charge, _reason(reason), time.time_ns()),
    )


class Ledger:
    def __init__(self, path: Path):
        self.path = Path(path).resolve()
        with self._db(write=True, create=True) as db:
            names = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if names - {"stars_orders", "stars_issues"}:
                raise StarsError("Use a dedicated Stars ledger")
            db.execute(f"PRAGMA application_id={_APP_ID}")
            for sql in _SCHEMA:
                db.execute(sql)

    @contextmanager
    def _db(self, write=False, create=False):
        mode = "rwc" if create else ("rw" if write else "ro")
        db = sqlite3.connect(
            self.path.as_uri() + "?mode=" + mode, uri=True, timeout=1.5, isolation_level=None
        )
        try:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA synchronous=FULL")
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            app = db.execute("PRAGMA application_id").fetchone()[0]
            if app != _APP_ID and not (create and app == 0):
                raise StarsError("Unexpected ledger file")
            yield db
            db.commit()
        finally:
            db.close()

    def save(self, q: Quote, sku: int, order_no: str, original: str, currency: str) -> None:
        invoice(q)  # Share the wire protocol's validation and amount limits.
        if (
            type(sku) is not int
            or not 0 < sku < 2**63
            or q.product_id >= 2**63
            or q.expires >= 2**63
            or not _identifier(order_no)
            or not isinstance(original, str)
            or not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", original)
            or not isinstance(currency, str)
            or not re.fullmatch(r"[A-Z]{3,12}", currency)
        ):
            raise StarsError("Invalid order metadata")
        with self._db(write=True) as db:
            old = _order(
                db.execute(
                    "SELECT * FROM stars_orders WHERE key=? OR order_no=?", (q.key, order_no)
                ).fetchone()
            )
            if old:
                if (old["q"], old["sku"], old["order_no"], old["original"], old["currency"]) != (
                    q,
                    sku,
                    order_no,
                    original,
                    currency,
                ):
                    raise StarsError("Conflicting Stars order")
                return
            db.execute(
                """INSERT INTO stars_orders(key,uid,product_id,title,quantity,unit_stars,
                          expires,sku,order_no,original,currency,changed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    q.key,
                    q.uid,
                    q.product_id,
                    q.title,
                    q.quantity,
                    q.unit_stars,
                    q.expires,
                    sku,
                    order_no,
                    original,
                    currency,
                    time.time_ns(),
                ),
            )

    def get(self, key: str, uid: int) -> dict | None:
        if not _uid(uid) or not isinstance(key, str):
            return None
        with self._db() as db:
            return _order(
                db.execute("SELECT * FROM stars_orders WHERE key=? AND uid=?", (key, uid)).fetchone()
            )

    def list(self, uid: int, page: int = 0) -> list[dict]:
        if not _uid(uid) or type(page) is not int or not 0 <= page < 2**60:
            return []
        with self._db() as db:
            return [
                _order(r)
                for r in db.execute(
                    "SELECT * FROM stars_orders WHERE uid=? ORDER BY seq DESC LIMIT 5 OFFSET ?",
                    (uid, page * 5),
                )
            ]

    def approve(self, key: str, uid: int, query_id: str, now: int) -> bool:
        if (
            not _uid(uid)
            or not isinstance(key, str)
            or not _identifier(query_id)
            or type(now) is not int
            or not 0 <= now < 2**63
        ):
            return False
        with self._db(write=True) as db:
            changed = db.execute(
                """UPDATE OR IGNORE stars_orders SET status='approved',query_id=?,changed=?
                WHERE key=? AND uid=? AND expires>? AND status='pending' AND charge IS NULL""",
                (query_id, time.time_ns(), key, uid, now),
            ).rowcount
            return (
                changed == 1
                or db.execute(
                    """SELECT 1 FROM stars_orders WHERE key=? AND uid=?
                   AND expires>? AND status='approved' AND query_id=?""",
                    (key, uid, now, query_id),
                ).fetchone()
                is not None
            )

    def cancel(self, key: str, uid: int) -> bool:
        if not _uid(uid) or not isinstance(key, str):
            return False
        with self._db(write=True) as db:
            return (
                db.execute(
                    """UPDATE stars_orders SET status='canceled',changed=?
                WHERE key=? AND uid=? AND status='pending' AND charge IS NULL""",
                    (time.time_ns(), key, uid),
                ).rowcount
                == 1
            )

    def sweep(self, now: int) -> int:
        if type(now) is not int or not 0 <= now < 2**63:
            raise StarsError("Invalid sweep time")
        with self._db(write=True) as db:
            return db.execute(
                """UPDATE stars_orders SET status='expired',changed=?
                WHERE expires<=? AND status IN ('pending','approved') AND charge IS NULL""",
                (time.time_ns(), now),
            ).rowcount

    def receipt(self, key: str, uid: int, charge: str) -> str:
        """Claim a verified charge once. Any conflicting claim is held for manual review."""
        with self._db(write=True) as db:
            if not _identifier(charge) or not isinstance(key, str) or not _uid(uid):
                _issue(db, key, charge, "malformed_receipt")
                return "review"
            row = db.execute("SELECT status,charge,uid FROM stars_orders WHERE key=?", (key,)).fetchone()
            if row is None or row["uid"] != uid:
                _issue(db, key, charge, "missing_order" if row is None else "wrong_buyer")
                return "review"
            if row["charge"] == charge:
                return row["status"]
            if row["charge"] is not None:
                _issue(db, key, charge, "second_charge")
                return "review"
            if db.execute(
                """SELECT 1 FROM stars_orders WHERE charge=?
                             UNION ALL SELECT 1 FROM stars_issues WHERE charge=? LIMIT 1""",
                (charge, charge),
            ).fetchone():
                _issue(db, key, charge, "charge_conflict")
                return "review"
            status = "received" if row["status"] == "approved" else "review"
            reason = "" if status == "received" else "receipt_after_" + row["status"]
            db.execute(
                "UPDATE stars_orders SET status=?,charge=?,reason=?,changed=? WHERE key=?",
                (status, charge, reason, time.time_ns(), key),
            )
            return status

    def transition(self, key: str, before: str, after: str, reason: str = "") -> bool:
        if (
            not isinstance(key, str)
            or not isinstance(before, str)
            or not isinstance(after, str)
            or after not in _ALLOWED.get(before, ())
        ):
            return False
        with self._db(write=True) as db:
            return (
                db.execute(
                    """UPDATE stars_orders SET status=?,reason=?,changed=?
               WHERE key=? AND status=?""",
                    (after, _reason(reason) if reason else "", time.time_ns(), key, before),
                ).rowcount
                == 1
            )

    def work(self, limit: int = 20) -> list[dict]:
        if type(limit) is not int or not 0 < limit < 2**63:
            return []
        with self._db(write=True) as db:
            batch = db.execute(
                """SELECT * FROM stars_orders
                    WHERE status IN ('received','paid','delivering') ORDER BY changed,seq LIMIT ?""",
                (limit,),
            ).fetchall()
            # Rotate long-running deliveries so failed requests cannot starve later receipts.
            tick = time.time_ns()
            db.executemany(
                "UPDATE stars_orders SET changed=? WHERE seq=?", ((tick, r["seq"]) for r in batch)
            )
            return [_order(r) for r in batch]

    def reviews(self, limit: int = 10) -> list[dict]:
        if type(limit) is not int or not 0 < limit < 2**63:
            return []
        with self._db() as db:
            return [
                _order(r)
                for r in db.execute(
                    """SELECT * FROM stars_orders
                    WHERE status='review' ORDER BY changed DESC,seq DESC LIMIT ?""",
                    (limit,),
                )
            ]

    def record_issue(self, key: str, charge: str, reason: str) -> None:
        with self._db(write=True) as db:
            _issue(db, key, charge, reason)

    def refund_notice(self, key: str, charge: str) -> None:
        """Stop pending sends and repeat retrieval. Shop refunds require reconciliation."""
        with self._db(write=True) as db:
            _issue(db, key, charge, "refund_notice")
            if _identifier(charge):
                db.execute(
                    """UPDATE stars_orders SET status='review',reason='refund_notice',changed=?
                    WHERE charge=?""",
                    (time.time_ns(), charge),
                )

    def issues(self) -> list[dict]:
        with self._db() as db:
            return [
                dict(r)
                for r in db.execute(
                    "SELECT key,charge,reason FROM stars_issues ORDER BY seq DESC LIMIT 10"
                )
            ]
