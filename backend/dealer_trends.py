"""Historical cadence and comparable USD profit windows."""

from datetime import date, timedelta

from fastapi import HTTPException

from backend.dealer_data import cadence_rows, cadence_settings, snapshot, snapshot_cutoff, years_earlier


def dealer_trends(dealer_id: int):
    with snapshot() as db:
        dealer = db.execute(
            "SELECT dealer_id, dealer_code, name FROM dealers WHERE dealer_id = ?", (dealer_id,)
        ).fetchone()
        if dealer is None:
            raise HTTPException(404, "Dealer not found.")
        cutoff = snapshot_cutoff(db)
        orders = [dict(row) for row in db.execute("""
            SELECT DISTINCT order_date, order_number, currency
            FROM orders
            WHERE dealer_id = ? AND order_date <= ?
            ORDER BY order_date, order_number, currency
        """, (dealer_id, cutoff.isoformat()))]

        cadence = []
        if orders:
            day = date.fromisoformat(orders[0]["order_date"])
            was_overdue = False
            while day <= cutoff:
                # The queue query applies the same cutoff to last order, gaps and profit.
                row = cadence_rows(db, cadence_settings(day), dealer_id).fetchone()
                overdue = row["DaysPastThreshold"] is not None
                cadence.append({
                    "date": day.isoformat(),
                    "days_since_order": row["DaysSinceOrder"],
                    "threshold": row["AlertAfterDays"],
                    "became_overdue": overdue and not was_overdue,
                })
                was_overdue = overdue
                day += timedelta(days=1)
    return {"dealer": dict(dealer), "as_of_date": cutoff, "orders": orders, "cadence": cadence}


def dealer_impact():
    with snapshot() as db:
        cutoff = snapshot_cutoff(db)
        previous_end = years_earlier(cutoff, 1)
        current_start = cutoff - timedelta(days=89)
        previous_start = previous_end - timedelta(days=89)
        first_date = date.fromisoformat(db.execute("SELECT MIN(order_date) FROM orders").fetchone()[0])
        rows = [dict(row) for row in db.execute("""
            WITH totals AS (
                SELECT d.dealer_id, d.name,
                       SUM(CASE WHEN o.order_date BETWEEN :current_start AND :current_end
                                THEN o.usd_profit_units ELSE 0 END) AS current_units,
                       SUM(CASE WHEN o.order_date BETWEEN :previous_start AND :previous_end
                                THEN o.usd_profit_units ELSE 0 END) AS previous_units
                FROM orders AS o
                JOIN dealers AS d USING (dealer_id)
                WHERE o.currency = 'USD' AND o.usd_profit_units IS NOT NULL AND (
                    o.order_date BETWEEN :current_start AND :current_end
                    OR o.order_date BETWEEN :previous_start AND :previous_end
                )
                GROUP BY d.dealer_id
            )
            SELECT *, current_units - previous_units AS change_units
            FROM totals
            ORDER BY change_units, dealer_id
        """, dict(
            current_start=current_start.isoformat(), current_end=cutoff.isoformat(),
            previous_start=previous_start.isoformat(), previous_end=previous_end.isoformat(),
        ))]
    return {
        "current": {"start": current_start, "end": cutoff},
        "prior_year": {"start": previous_start, "end": previous_end},
        "partial_history": previous_start < first_date,
        "totals": {field: sum(row[field] for row in rows) for field in ("current_units", "previous_units", "change_units")},
        "dealers": rows,
    }
