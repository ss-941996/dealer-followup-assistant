"""Read-only queries for the bundled AdventureWorks reseller snapshot."""

import logging
import sqlite3
from calendar import monthrange
from collections import Counter
from contextlib import closing, contextmanager
from datetime import date
from pathlib import Path

from fastapi import HTTPException

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "data" / "dealer-demo.sqlite3"
QUEUE_SQL = (ROOT / "sql" / "dealer_queue.sqlite.sql").read_text(encoding="utf-8")
logger = logging.getLogger(__name__)


@contextmanager
def snapshot():
    try:
        with closing(sqlite3.connect(f"{SNAPSHOT.as_uri()}?mode=ro", uri=True)) as connection:
            connection.row_factory = sqlite3.Row
            yield connection
    except sqlite3.Error as exc:
        logger.exception("Could not read the dealer snapshot")
        raise HTTPException(503, "Could not read the bundled dealer database.") from exc


def years_earlier(day: date, years: int) -> date:
    year = day.year - years
    return day.replace(year=year, day=min(day.day, monthrange(year, day.month)[1]))


def snapshot_cutoff(db: sqlite3.Connection) -> date:
    return date.fromisoformat(db.execute("SELECT MAX(order_date) FROM orders").fetchone()[0])


def cadence_settings(cutoff: date) -> dict:
    return {
        "AsOfDate": cutoff.isoformat(),
        "HistoryStart": years_earlier(cutoff, 2).isoformat(),
        "MinimumGaps": 3,
        "MinimumGraceDays": 30,
        "GapMultiplier": 1.5,
    }


def cadence_rows(db: sqlite3.Connection, settings: dict, dealer_id: int | None = None):
    return db.execute(QUEUE_SQL, dict(
        as_of=settings["AsOfDate"], history_start=settings["HistoryStart"],
        minimum_gaps=settings["MinimumGaps"], grace_days=settings["MinimumGraceDays"],
        multiplier=settings["GapMultiplier"], dealer_id=dealer_id,
    ))


def dealer_queue():
    with snapshot() as db:
        settings = cadence_settings(snapshot_cutoff(db))
        dealers = [dict(row) for row in cadence_rows(db, settings)]
    counts = Counter(dealer["ActivityStatus"] for dealer in dealers)
    return {
        "settings": settings,
        "counts": [{"ActivityStatus": status, "Dealers": counts[status]} for status in sorted(counts)],
        "dealers": dealers,
    }


def dealer_evidence(dealer_id: int):
    queue = dealer_queue()
    dealer = next((row for row in queue["dealers"] if row["DealerID"] == dealer_id), None)
    if dealer is None:
        raise HTTPException(404, "Dealer not found.")

    as_of = queue["settings"]["AsOfDate"]
    check_matches = dealer["ActivityStatus"] in {"Overdue for follow-up", "No observed orders"}
    with snapshot() as db:
        activity = db.execute("""
            SELECT NULLIF(currency, '') AS CurrencyCode, NULLIF(territory, '') AS Territory,
                   COUNT(DISTINCT order_number) AS OrderCount, MAX(order_date) AS LastOrderDate
            FROM orders
            WHERE dealer_id = ? AND order_date <= ?
            GROUP BY currency, territory
            ORDER BY LastOrderDate DESC, CurrencyCode, Territory
        """, (dealer_id, as_of)).fetchall()
        matches = db.execute("""
            SELECT d.dealer_id AS DealerID, d.dealer_code AS DealerCode, d.name AS Dealer,
                   m.phone_match AS PhoneMatch, m.address_match AS AddressMatch,
                   (SELECT MAX(o.order_date) FROM orders AS o
                    WHERE o.dealer_id = d.dealer_id AND o.order_date <= ?) AS LastOrderDate
            FROM account_matches AS m
            JOIN dealers AS d ON d.dealer_id = m.candidate_id
            WHERE m.dealer_id = ?
            ORDER BY LastOrderDate DESC, DealerID
        """, (as_of, dealer_id)).fetchall() if check_matches else []
    return {
        "as_of_date": as_of,
        "dealer": dealer,
        "currency_territory_activity": [dict(row) for row in activity],
        "account_match_checked": check_matches,
        "possible_account_matches": [
            dict(row) | {"PhoneMatch": bool(row["PhoneMatch"]), "AddressMatch": bool(row["AddressMatch"])}
            for row in matches
        ],
    }


def dealer_activity_example():
    with snapshot() as db:
        orders = [dict(row) for row in db.execute("""
            SELECT DISTINCT dealer_id AS DealerID, order_number AS SalesOrderNumber,
                   order_date AS OrderDate, NULLIF(currency, '') AS CurrencyCode,
                   CASE WHEN order_date < '2013-01-01' THEN 'Prior' ELSE 'Current' END AS ReviewPeriod
            FROM orders
            WHERE dealer_id = 686 AND (
                order_date BETWEEN '2012-01-01' AND '2012-11-29'
                OR order_date BETWEEN '2013-01-01' AND '2013-11-29'
            )
            ORDER BY OrderDate, SalesOrderNumber, CurrencyCode
        """)]
        dealer = db.execute("""
            SELECT dealer_id AS DealerID, dealer_code AS DealerCode, name AS ResellerName
            FROM dealers WHERE dealer_id = 686
        """).fetchone()
    if dealer is None:
        return {"summary": [], "orders": []}
    summary = dict(dealer)
    for period in ("Prior", "Current"):
        matching = [order for order in orders if order["ReviewPeriod"] == period]
        summary[f"{period}AllOrders"] = len({order["SalesOrderNumber"] for order in matching})
        summary[f"{period}USDOrders"] = len({
            order["SalesOrderNumber"] for order in matching if order["CurrencyCode"] == "USD"
        })
    for name in ("USD", "All"):
        status = "No prior orders to compare"
        if summary[f"Current{name}Orders"]:
            status = "Still active"
        elif summary[f"Prior{name}Orders"]:
            status = "No current orders"
        summary["USDOnlyStatus" if name == "USD" else "AllCurrenciesStatus"] = status
    return {"summary": [summary], "orders": orders}
