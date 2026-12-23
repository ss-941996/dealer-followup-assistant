"""Reconcile gross profit changes within each order currency."""

from datetime import timedelta

from fastapi import HTTPException

from backend.dealer_data import snapshot, snapshot_cutoff, years_earlier


def dealer_profit():
    with snapshot() as db:
        if not any(row["name"] == "profit_units" for row in db.execute("PRAGMA table_info(orders)")):
            raise HTTPException(503, "Refresh the demo snapshot to view gross profit by currency.")
        cutoff = snapshot_cutoff(db)
        prior_end = years_earlier(cutoff, 1)
        current_start = cutoff - timedelta(days=89)
        prior_start = prior_end - timedelta(days=89)
        first_order = db.execute("SELECT MIN(order_date) FROM orders").fetchone()[0]
        rows = db.execute("""
            WITH totals AS (
                SELECT o.currency, d.dealer_id, d.name,
                       SUM(CASE WHEN o.order_date BETWEEN :current_start AND :current_end
                                THEN o.profit_units ELSE 0 END) AS current_units,
                       SUM(CASE WHEN o.order_date BETWEEN :prior_start AND :prior_end
                                THEN o.profit_units ELSE 0 END) AS prior_units
                FROM orders AS o
                JOIN dealers AS d USING (dealer_id)
                WHERE o.order_date BETWEEN :current_start AND :current_end
                   OR o.order_date BETWEEN :prior_start AND :prior_end
                GROUP BY o.currency, d.dealer_id
            )
            SELECT *, current_units - prior_units AS change_units
            FROM totals
            ORDER BY currency, change_units, dealer_id
        """, {
            "current_start": current_start.isoformat(),
            "current_end": cutoff.isoformat(),
            "prior_start": prior_start.isoformat(),
            "prior_end": prior_end.isoformat(),
        })
        currencies = {
            row["currency"]: {"dealers": [], "totals": {"current_units": 0, "prior_units": 0, "change_units": 0}}
            for row in db.execute("SELECT DISTINCT currency FROM orders ORDER BY currency")
        }
        for row in rows:
            record = dict(row)
            group = currencies[record.pop("currency")]
            group["dealers"].append(record)
            for key in group["totals"]:
                group["totals"][key] += row[key]

    return {
        "current": {"start": current_start, "end": cutoff},
        "prior": {"start": prior_start, "end": prior_end},
        "partial_history": prior_start.isoformat() < first_order,
        "currencies": currencies,
    }
