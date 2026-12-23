WITH selected AS (
    SELECT dealer_id, name FROM dealers WHERE :dealer_id IS NULL OR dealer_id = :dealer_id
),
history AS (
    SELECT dealer_id, MAX(order_date) AS last_order
    FROM selected JOIN orders USING (dealer_id)
    WHERE order_date <= :as_of
    GROUP BY dealer_id
),
order_days AS (
    SELECT DISTINCT dealer_id, order_date
    FROM selected JOIN orders USING (dealer_id)
    WHERE order_date BETWEEN :history_start AND :as_of
),
previous_orders AS (
    SELECT dealer_id, order_date,
           LAG(order_date) OVER (PARTITION BY dealer_id ORDER BY order_date) AS previous_day
    FROM order_days
),
gaps AS (
    SELECT dealer_id, JULIANDAY(order_date) - JULIANDAY(previous_day) AS gap_days
    FROM previous_orders
    WHERE previous_day IS NOT NULL
),
ranked AS (
    SELECT dealer_id, gap_days,
           ROW_NUMBER() OVER (PARTITION BY dealer_id ORDER BY gap_days) AS gap_rank,
           COUNT(*) OVER (PARTITION BY dealer_id) AS gap_count
    FROM gaps
),
cadence AS (
    SELECT dealer_id, MAX(gap_count) AS observed_gaps, AVG(gap_days) AS median_gap
    FROM ranked
    WHERE gap_rank IN ((gap_count + 1) / 2, (gap_count + 2) / 2)
    GROUP BY dealer_id
),
metrics AS (
    SELECT d.dealer_id AS DealerID, d.name AS Dealer, h.last_order AS LastOrderDate,
           CAST(JULIANDAY(:as_of) - JULIANDAY(h.last_order) AS INTEGER) AS DaysSinceOrder,
           COALESCE(c.observed_gaps, 0) AS ObservedGaps, c.median_gap AS MedianGapDays,
           CASE WHEN c.observed_gaps >= :minimum_gaps THEN
               MAX(c.median_gap + :grace_days, c.median_gap * :multiplier)
           END AS raw_threshold
    FROM selected AS d
    LEFT JOIN history AS h USING (dealer_id)
    LEFT JOIN cadence AS c USING (dealer_id)
),
thresholds AS (
    SELECT DealerID, Dealer, LastOrderDate, DaysSinceOrder, ObservedGaps, MedianGapDays,
           CAST(raw_threshold AS INTEGER) + (raw_threshold > CAST(raw_threshold AS INTEGER)) AS AlertAfterDays
    FROM metrics
),
profit AS (
    SELECT h.dealer_id, SUM(o.usd_profit_units) / 10000.0 AS prior_usd_gross_profit
    FROM history AS h
    JOIN orders AS o ON o.dealer_id = h.dealer_id
    WHERE o.currency = 'USD'
      AND o.order_date BETWEEN DATE(h.last_order, '-364 days') AND h.last_order
    GROUP BY h.dealer_id
)
SELECT t.*,
       CASE
           WHEN LastOrderDate IS NULL THEN 'No observed orders'
           WHEN ObservedGaps < :minimum_gaps THEN 'Insufficient recent history'
           WHEN DaysSinceOrder > AlertAfterDays THEN 'Overdue for follow-up'
           ELSE 'Within reorder window'
       END AS ActivityStatus,
       CASE WHEN DaysSinceOrder > AlertAfterDays THEN DaysSinceOrder - AlertAfterDays END AS DaysPastThreshold,
       p.prior_usd_gross_profit AS PriorUSDGrossProfit
FROM thresholds AS t
LEFT JOIN profit AS p ON p.dealer_id = t.DealerID
ORDER BY DaysPastThreshold DESC, DealerID
