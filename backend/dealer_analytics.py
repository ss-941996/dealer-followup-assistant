"""Read dealer directory and gross profit trends from the demo snapshot."""

from typing import Literal

from fastapi import HTTPException

from backend.dealer_data import snapshot


def dealer_library():
    with snapshot() as db:
        rows = db.execute("""
            SELECT d.dealer_id AS id, d.dealer_code AS code, d.name,
                   MAX(o.order_date) AS last_order,
                   COUNT(DISTINCT o.order_number) AS order_count,
                   GROUP_CONCAT(DISTINCT o.currency) AS currencies
            FROM dealers AS d LEFT JOIN orders AS o USING (dealer_id)
            GROUP BY d.dealer_id
            ORDER BY d.name COLLATE NOCASE, d.dealer_id
        """)
        return [
            dict(row) | {"currencies": sorted(row["currencies"].split(",")) if row["currencies"] else []}
            for row in rows
        ]


def dealer_profile(dealer_id: int):
    with snapshot() as db:
        dealer = db.execute("""
            SELECT dealer_id AS id, dealer_code AS code, name FROM dealers WHERE dealer_id = ?
        """, (dealer_id,)).fetchone()
        if dealer is None:
            raise HTTPException(404, "Dealer not found.")
        orders = db.execute("""
            SELECT order_number, order_date, currency, territory, profit_units
            FROM orders WHERE dealer_id = ?
            ORDER BY order_date DESC, order_number, currency, territory
        """, (dealer_id,))
        order_rows = [dict(order) for order in orders]
        matches = db.execute("""
            WITH linked AS (
                SELECT candidate_id AS id, phone_match, address_match
                FROM account_matches WHERE dealer_id = :id
                UNION ALL
                SELECT dealer_id AS id, phone_match, address_match
                FROM account_matches WHERE candidate_id = :id
            )
            SELECT d.dealer_id AS id, d.dealer_code AS code, d.name,
                   MAX(phone_match) AS phone_match, MAX(address_match) AS address_match
            FROM linked JOIN dealers AS d ON d.dealer_id = linked.id
            GROUP BY d.dealer_id ORDER BY d.name COLLATE NOCASE, d.dealer_id
        """, {"id": dealer_id})
        return dict(dealer) | {"orders": order_rows, "matches": [dict(match) for match in matches]}


def dealer_period_trends(grain: Literal["month", "quarter", "year", "all"] = "month"):
    with snapshot() as db:
        coverage = dict(db.execute("""
            SELECT MIN(order_date) AS first_order, MAX(order_date) AS last_order FROM orders
        """).fetchone())
        rows = db.execute("""
            SELECT CASE :grain
                       WHEN 'all' THEN 'all'
                       WHEN 'year' THEN substr(o.order_date, 1, 4)
                       WHEN 'quarter' THEN printf('%s-%02d', substr(o.order_date, 1, 4),
                           ((CAST(substr(o.order_date, 6, 2) AS INTEGER) - 1) / 3) * 3 + 1)
                       ELSE substr(o.order_date, 1, 7)
                   END AS period, o.currency,
                   d.dealer_id AS id, d.name,
                   COUNT(DISTINCT o.order_number) AS order_count, SUM(o.profit_units) AS profit
            FROM orders AS o JOIN dealers AS d USING (dealer_id)
            GROUP BY period, o.currency, d.dealer_id
            ORDER BY period DESC, o.currency, d.dealer_id
        """, {"grain": grain})
        return {"coverage": coverage, "rows": [dict(row) for row in rows]}
