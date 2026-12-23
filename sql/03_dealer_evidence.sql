-- Parameters supplied by FastAPI.
SET NOCOUNT ON;
DECLARE @DealerID int = ?;
DECLARE @AsOfDate date = ?;
DECLARE @CheckAccountMatches bit = ?;
DECLARE @EndExclusive date = DATEADD(day, 1, @AsOfDate);

-- Check the latest order in each currency and territory for the same key.
SELECT c.CurrencyAlternateKey AS CurrencyCode,
       t.SalesTerritoryRegion AS Territory,
       COUNT(DISTINCT f.SalesOrderNumber) AS OrderCount,
       MAX(CAST(f.OrderDate AS date)) AS LastOrderDate
FROM dbo.FactResellerSales AS f
LEFT JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey
LEFT JOIN dbo.DimSalesTerritory AS t ON t.SalesTerritoryKey = f.SalesTerritoryKey
WHERE f.ResellerKey = @DealerID
  AND f.OrderDate < @EndExclusive
GROUP BY c.CurrencyAlternateKey, t.SalesTerritoryRegion
ORDER BY LastOrderDate DESC, CurrencyCode, Territory;

-- Exact matches after normalizing case, whitespace, and common separators.
-- Geography, postal code and address line 2 help distinguish shared buildings.
WITH Contacts AS (
    SELECT r.ResellerKey, r.ResellerAlternateKey, r.ResellerName,
           r.GeographyKey, g.PostalCode,
           NULLIF(REPLACE(TRANSLATE(TRIM(r.Phone), '()+.-', '     '), ' ', ''), '') AS PhoneKey,
           NULLIF(UPPER(REPLACE(TRANSLATE(TRIM(r.AddressLine1), ',.-', '   '), ' ', '')), '') AS StreetKey,
           NULLIF(UPPER(REPLACE(TRANSLATE(TRIM(r.AddressLine2), ',.-', '   '), ' ', '')), '') AS UnitKey
    FROM dbo.DimReseller AS r
    LEFT JOIN dbo.DimGeography AS g ON g.GeographyKey = r.GeographyKey
),
Matches AS (
    SELECT candidate.ResellerKey, candidate.ResellerAlternateKey, candidate.ResellerName,
           CONVERT(bit, CASE WHEN candidate.PhoneKey = selected.PhoneKey THEN 1 ELSE 0 END) AS PhoneMatch,
           CONVERT(bit, CASE WHEN candidate.StreetKey = selected.StreetKey
                                  AND candidate.GeographyKey = selected.GeographyKey
                                  AND candidate.PostalCode = selected.PostalCode
                                  AND COALESCE(candidate.UnitKey, '') = COALESCE(selected.UnitKey, '')
                            THEN 1 ELSE 0 END) AS AddressMatch
    FROM Contacts AS selected
    JOIN Contacts AS candidate ON candidate.ResellerKey <> selected.ResellerKey
    WHERE selected.ResellerKey = @DealerID AND @CheckAccountMatches = 1
)
SELECT m.ResellerKey AS DealerID, m.ResellerAlternateKey AS DealerCode,
       m.ResellerName AS Dealer, m.PhoneMatch, m.AddressMatch, a.LastOrderDate
FROM Matches AS m
OUTER APPLY (
    SELECT MAX(CAST(f.OrderDate AS date)) AS LastOrderDate
    FROM dbo.FactResellerSales AS f
    WHERE f.ResellerKey = m.ResellerKey AND f.OrderDate < @EndExclusive
) AS a
WHERE m.PhoneMatch = 1 OR m.AddressMatch = 1
ORDER BY a.LastOrderDate DESC, m.ResellerKey;
