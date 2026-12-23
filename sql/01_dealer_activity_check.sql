-- Part 1: Compare a currency-filtered activity flag with the dealer's full order history.
USE [AdventureWorksDW2022];
GO
SET NOCOUNT ON;

DECLARE @DealerName nvarchar(255) = N'Finished Parts Shop';
DECLARE @PriorStart date = '20120101';
DECLARE @PriorEndExclusive date = '20121130';
DECLARE @CurrentStart date = '20130101';
DECLARE @CurrentEndExclusive date = '20131130';

-- Each order may have many product lines. Keep one row per order and currency
-- for the evidence grid, and count distinct order numbers in the summary.
SELECT DISTINCT
    r.ResellerKey,
    r.ResellerAlternateKey AS DealerCode,
    r.ResellerName,
    f.SalesOrderNumber,
    CAST(f.OrderDate AS date) AS OrderDate,
    c.CurrencyAlternateKey AS CurrencyCode,
    CASE WHEN f.OrderDate < @PriorEndExclusive THEN 'Prior' ELSE 'Current' END AS ReviewPeriod
INTO #DealerActivityEvidence
FROM dbo.FactResellerSales AS f
JOIN dbo.DimReseller AS r ON r.ResellerKey = f.ResellerKey
LEFT JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey
WHERE r.ResellerName = @DealerName
  AND ((f.OrderDate >= @PriorStart AND f.OrderDate < @PriorEndExclusive)
    OR (f.OrderDate >= @CurrentStart AND f.OrderDate < @CurrentEndExclusive));

-- Grid 1: Apply the same rule to the two views of the dealer's orders.
WITH OrderCounts AS (
    SELECT
        ResellerKey,
        COUNT(DISTINCT CASE WHEN ReviewPeriod = 'Prior' AND CurrencyCode = 'USD'
                            THEN SalesOrderNumber END) AS PriorUSDOrders,
        COUNT(DISTINCT CASE WHEN ReviewPeriod = 'Current' AND CurrencyCode = 'USD'
                            THEN SalesOrderNumber END) AS CurrentUSDOrders,
        COUNT(DISTINCT CASE WHEN ReviewPeriod = 'Prior'
                            THEN SalesOrderNumber END) AS PriorAllOrders,
        COUNT(DISTINCT CASE WHEN ReviewPeriod = 'Current'
                            THEN SalesOrderNumber END) AS CurrentAllOrders
    FROM #DealerActivityEvidence
    GROUP BY ResellerKey
)
SELECT
    r.ResellerKey AS DealerID,
    r.ResellerAlternateKey AS DealerCode,
    r.ResellerName,
    COALESCE(o.PriorUSDOrders, 0) AS PriorUSDOrders,
    COALESCE(o.CurrentUSDOrders, 0) AS CurrentUSDOrders,
    COALESCE(o.PriorAllOrders, 0) AS PriorAllOrders,
    COALESCE(o.CurrentAllOrders, 0) AS CurrentAllOrders,
    CASE
        WHEN o.CurrentUSDOrders > 0 THEN 'Still active'
        WHEN o.PriorUSDOrders > 0 THEN 'No current orders'
        ELSE 'No prior orders to compare'
    END AS USDOnlyStatus,
    CASE
        WHEN o.CurrentAllOrders > 0 THEN 'Still active'
        WHEN o.PriorAllOrders > 0 THEN 'No current orders'
        ELSE 'No prior orders to compare'
    END AS AllCurrenciesStatus
FROM dbo.DimReseller AS r
LEFT JOIN OrderCounts AS o ON o.ResellerKey = r.ResellerKey
WHERE r.ResellerName = @DealerName
ORDER BY r.ResellerKey;

-- Grid 2: Show which orders support the classification.
SELECT ResellerKey AS DealerID, SalesOrderNumber, OrderDate, CurrencyCode, ReviewPeriod
FROM #DealerActivityEvidence
ORDER BY DealerID, OrderDate, SalesOrderNumber, CurrencyCode;

DROP TABLE #DealerActivityEvidence;
