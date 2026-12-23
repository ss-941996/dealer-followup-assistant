-- Part 2: Flag dealers whose time since last order exceeds their usual buying gap.
USE [AdventureWorksDW2022];
GO
SET NOCOUNT ON;

-- Supply a historical cutoff to replay earlier decisions. NULL uses the latest
-- order date available in the extract, so today's date cannot make everyone overdue.
DECLARE @AsOfDate date = NULL;
SET @AsOfDate = COALESCE(@AsOfDate, (
    SELECT MAX(CAST(OrderDate AS date)) FROM dbo.FactResellerSales
));
DECLARE @HistoryStart date = DATEADD(month, -24, @AsOfDate);
DECLARE @MinGaps int = 3;
DECLARE @GraceDays int = 30;
DECLARE @GapMultiplier decimal(4, 2) = 1.50;

WITH AllHistory AS (
    SELECT ResellerKey, MAX(CAST(OrderDate AS date)) AS LastOrderDate
    FROM dbo.FactResellerSales
    WHERE OrderDate < DATEADD(day, 1, @AsOfDate)
    GROUP BY ResellerKey
),
OrderDays AS (
    SELECT DISTINCT ResellerKey, CAST(OrderDate AS date) AS OrderDay
    FROM dbo.FactResellerSales
    WHERE OrderDate >= @HistoryStart
      AND OrderDate < DATEADD(day, 1, @AsOfDate)
),
PreviousOrders AS (
    SELECT ResellerKey, OrderDay,
           LAG(OrderDay) OVER (PARTITION BY ResellerKey ORDER BY OrderDay) AS PreviousDay
    FROM OrderDays
),
Gaps AS (
    SELECT ResellerKey, DATEDIFF(day, PreviousDay, OrderDay) AS GapDays
    FROM PreviousOrders
    WHERE PreviousDay IS NOT NULL
),
RankedGaps AS (
    SELECT ResellerKey, GapDays,
           ROW_NUMBER() OVER (PARTITION BY ResellerKey ORDER BY GapDays) AS GapRank,
           COUNT(*) OVER (PARTITION BY ResellerKey) AS ObservedGaps
    FROM Gaps
),
Cadence AS (
    SELECT ResellerKey, MAX(ObservedGaps) AS ObservedGaps,
           AVG(CAST(GapDays AS decimal(9, 1))) AS MedianGapDays
    FROM RankedGaps
    WHERE GapRank IN ((ObservedGaps + 1) / 2, (ObservedGaps + 2) / 2)
    GROUP BY ResellerKey
),
Thresholds AS (
    SELECT r.ResellerKey AS DealerID, r.ResellerName AS Dealer,
           a.LastOrderDate,
           DATEDIFF(day, a.LastOrderDate, @AsOfDate) AS DaysSinceOrder,
           COALESCE(c.ObservedGaps, 0) AS ObservedGaps,
           CAST(c.MedianGapDays AS decimal(9, 1)) AS MedianGapDays,
           CASE WHEN c.ObservedGaps >= @MinGaps THEN CONVERT(int, CEILING(
               CASE WHEN c.MedianGapDays * @GapMultiplier > c.MedianGapDays + @GraceDays
                    THEN c.MedianGapDays * @GapMultiplier
                    ELSE c.MedianGapDays + @GraceDays END
           )) END AS AlertAfterDays
    FROM dbo.DimReseller AS r
    LEFT JOIN AllHistory AS a ON a.ResellerKey = r.ResellerKey
    LEFT JOIN Cadence AS c ON c.ResellerKey = r.ResellerKey
)
SELECT *,
       CASE
           WHEN LastOrderDate IS NULL THEN 'No observed orders'
           WHEN ObservedGaps < @MinGaps THEN 'Insufficient recent history'
           WHEN DaysSinceOrder > AlertAfterDays THEN 'Overdue for follow-up'
           ELSE 'Within reorder window'
       END AS ActivityStatus,
       CASE WHEN DaysSinceOrder > AlertAfterDays
            THEN DaysSinceOrder - AlertAfterDays END AS DaysPastThreshold
INTO #DealerCadence
FROM Thresholds;

-- Grid 1: Dates and assumptions used to produce this snapshot.
SELECT @AsOfDate AS AsOfDate, @HistoryStart AS HistoryStart,
       @MinGaps AS MinimumGaps, @GraceDays AS MinimumGraceDays, @GapMultiplier AS GapMultiplier;

-- Grid 2: Size of each group.
SELECT ActivityStatus, COUNT(*) AS Dealers
FROM #DealerCadence
GROUP BY ActivityStatus
ORDER BY ActivityStatus;

-- Grid 3: Dealer queue. Keep monetary amounts in one currency group.
-- Use the 365 days ending on each dealer's last order so inactive accounts
-- can still be compared by their contribution during their last active year.
WITH PriorUSDProfit AS (
    SELECT d.DealerID,
           SUM(CONVERT(decimal(19, 4), f.SalesAmount - f.TotalProductCost)) AS PriorUSDGrossProfit
    FROM #DealerCadence AS d
    JOIN dbo.FactResellerSales AS f ON f.ResellerKey = d.DealerID
    JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey AND c.CurrencyAlternateKey = 'USD'
    WHERE f.OrderDate >= DATEADD(day, -364, d.LastOrderDate)
      AND f.OrderDate < DATEADD(day, 1, d.LastOrderDate)
    GROUP BY d.DealerID
)
SELECT d.*, p.PriorUSDGrossProfit
FROM #DealerCadence AS d
LEFT JOIN PriorUSDProfit AS p ON p.DealerID = d.DealerID
ORDER BY d.DaysPastThreshold DESC, d.DealerID;

-- Grid 4: The Part 1 dealer under the cadence rule.
SELECT *
FROM #DealerCadence
WHERE DealerID = 686;

DROP TABLE #DealerCadence;
