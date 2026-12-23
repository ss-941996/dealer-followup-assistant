-- Run in SSMS against the restored sample. Each result grid answers one question.
USE AdventureWorksDW2022;
SET NOCOUNT ON;

-- 1. Which tables and columns support the dashboard?
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'dbo'
  AND TABLE_NAME IN ('FactResellerSales', 'DimReseller', 'DimProduct',
                     'DimProductSubcategory', 'DimProductCategory',
                     'DimDate', 'DimSalesTerritory', 'DimCurrency')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 2. How much data is available, and what order dates does it cover?
SELECT COUNT_BIG(*) AS OrderLines,
       COUNT(DISTINCT SalesOrderNumber) AS Orders,
       COUNT(DISTINCT ResellerKey) AS Dealers,
       COUNT(DISTINCT ProductKey) AS Products,
       COUNT(DISTINCT SalesTerritoryKey) AS Territories,
       COUNT(DISTINCT CurrencyKey) AS CurrencyKeys,
       MIN(OrderDate) AS FirstOrderDate,
       MAX(OrderDate) AS LastOrderDate
FROM dbo.FactResellerSales;

-- 3. Are order-line keys unique?
SELECT COUNT_BIG(*) AS DuplicateOrderLineKeys
FROM (
    SELECT SalesOrderNumber, SalesOrderLineNumber
    FROM dbo.FactResellerSales
    GROUP BY SalesOrderNumber, SalesOrderLineNumber
    HAVING COUNT_BIG(*) > 1
) AS duplicates;

-- 4. Do the reporting joins work? Which values need review?
SELECT COUNT_BIG(*) AS JoinedRows,
       COUNT_BIG(CASE WHEN r.ResellerKey IS NULL THEN 1 END) AS UnmatchedDealer,
       COUNT_BIG(CASE WHEN p.ProductKey IS NULL THEN 1 END) AS UnmatchedProduct,
       COUNT_BIG(CASE WHEN c.ProductCategoryKey IS NULL THEN 1 END) AS NoProductCategory,
       COUNT_BIG(CASE WHEN d.DateKey IS NULL THEN 1 END) AS UnmatchedOrderDate,
       COUNT_BIG(CASE WHEN t.SalesTerritoryKey IS NULL THEN 1 END) AS UnmatchedTerritory,
       COUNT_BIG(CASE WHEN f.TotalProductCost IS NULL THEN 1 END) AS MissingCost,
       COUNT_BIG(CASE WHEN f.SalesAmount <= 0 THEN 1 END) AS NonpositiveSales,
       COUNT_BIG(CASE WHEN f.SalesAmount < f.TotalProductCost THEN 1 END) AS NegativeProfitLines
FROM dbo.FactResellerSales AS f
LEFT JOIN dbo.DimReseller AS r ON r.ResellerKey = f.ResellerKey
LEFT JOIN dbo.DimProduct AS p ON p.ProductKey = f.ProductKey
LEFT JOIN dbo.DimProductSubcategory AS s ON s.ProductSubcategoryKey = p.ProductSubcategoryKey
LEFT JOIN dbo.DimProductCategory AS c ON c.ProductCategoryKey = s.ProductCategoryKey
LEFT JOIN dbo.DimDate AS d ON d.DateKey = f.OrderDateKey
LEFT JOIN dbo.DimSalesTerritory AS t ON t.SalesTerritoryKey = f.SalesTerritoryKey;

-- 5. Find territory and currency slices with higher sales and lower profit
-- versus the same calendar quarter last year. Check period completeness before selection.
WITH quarterly AS (
    SELECT d.CalendarYear, d.CalendarQuarter, f.SalesTerritoryKey, f.CurrencyKey,
           COUNT_BIG(*) AS OrderLines,
           MIN(f.OrderDate) AS FirstOrderDate,
           MAX(f.OrderDate) AS LastOrderDate,
           SUM(CONVERT(decimal(19, 4), f.SalesAmount)) AS Sales,
           SUM(CONVERT(decimal(19, 4), f.TotalProductCost)) AS ProductCost,
           SUM(CONVERT(decimal(19, 4), f.SalesAmount - f.TotalProductCost)) AS GrossProfit
    FROM dbo.FactResellerSales AS f
    JOIN dbo.DimDate AS d ON d.DateKey = f.OrderDateKey
    GROUP BY d.CalendarYear, d.CalendarQuarter, f.SalesTerritoryKey, f.CurrencyKey
)
SELECT TOP (20)
       a.CalendarYear, a.CalendarQuarter, t.SalesTerritoryRegion AS Territory,
       c.CurrencyAlternateKey AS CurrencyCode, a.OrderLines,
       a.FirstOrderDate, a.LastOrderDate,
       b.FirstOrderDate AS PriorFirstOrderDate, b.LastOrderDate AS PriorLastOrderDate,
       a.Sales, a.ProductCost, a.GrossProfit,
       a.Sales - b.Sales AS SalesChange,
       a.GrossProfit - b.GrossProfit AS GrossProfitChange,
       CAST(100.0 * a.GrossProfit / NULLIF(a.Sales, 0) AS decimal(9, 2)) AS GrossMarginPct,
       CAST(100.0 * (a.GrossProfit / NULLIF(a.Sales, 0)
                  - b.GrossProfit / NULLIF(b.Sales, 0)) AS decimal(9, 2)) AS MarginChangePP
FROM quarterly AS a
JOIN quarterly AS b ON b.CalendarYear = a.CalendarYear - 1
                   AND b.CalendarQuarter = a.CalendarQuarter
                   AND b.SalesTerritoryKey = a.SalesTerritoryKey
                   AND b.CurrencyKey = a.CurrencyKey
LEFT JOIN dbo.DimSalesTerritory AS t ON t.SalesTerritoryKey = a.SalesTerritoryKey
LEFT JOIN dbo.DimCurrency AS c ON c.CurrencyKey = a.CurrencyKey
WHERE a.Sales > b.Sales AND a.GrossProfit < b.GrossProfit
ORDER BY GrossProfitChange, a.CalendarYear, a.CalendarQuarter, a.SalesTerritoryKey, a.CurrencyKey;
