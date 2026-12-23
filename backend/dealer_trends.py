"""Historical order activity and reorder cadence."""

from datetime import date, timedelta

from fastapi import HTTPException

from backend.dealer_data import cadence_rows, cadence_settings, snapshot, snapshot_cutoff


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
                # The queue query applies the same cutoff to last order and gaps.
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
