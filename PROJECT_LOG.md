# Dealer follow-up app

## What we are building

Help a sales manager decide which dealers are overdue for a follow-up. Before
flagging a dealer, check whether they still order under the same dealer ID in
another territory or currency. Flag possible matches under a different ID for
review and show the evidence.

## Decisions and evidence so far

| Decision | Evidence or reason | Status |
| --- | --- | --- |
| Start with dealer follow-up | In matched January–November windows, 364 dealers ordered in 2012. Of those, 88 had no orders in the 2013 window, including 60 with at least three orders in 2012. | Queried on the restored database |
| Check all currencies before flagging a dealer | Finished Parts Shop placed three EUR orders and one USD order in the 2012 window. It placed four EUR orders in the 2013 window. A USD-only report would flag a dealer whose order count was unchanged. | Queried on the restored database |
| Use SQL Server for detection | Order dates, dealer IDs, currency and territory are structured fields. SQL can reproduce each flag and return the supporting orders. | Design decision |
| Keep AI summaries tied to evidence | The order history can show when a dealer last bought. It may have no verified reason for the gap. A reviewer can record what they learn. | Design decision |
| Keep the interface in React and the API in FastAPI | The existing starter reads reseller profitability data. The dealer follow-up page and detection rules are the next build. | Starter in place |

## How to reproduce the first example

Run this in SSMS against the restored sample:

```sql
USE AdventureWorksDW2022;

SELECT r.ResellerAlternateKey AS DealerCode, r.ResellerName,
       YEAR(f.OrderDate) AS OrderYear, c.CurrencyAlternateKey AS CurrencyCode,
       COUNT(DISTINCT f.SalesOrderNumber) AS Orders
FROM dbo.FactResellerSales AS f
JOIN dbo.DimReseller AS r ON r.ResellerKey = f.ResellerKey
JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey
WHERE r.ResellerName = 'Finished Parts Shop'
  AND ((f.OrderDate >= '20120101' AND f.OrderDate < '20121130')
    OR (f.OrderDate >= '20130101' AND f.OrderDate < '20131130'))
GROUP BY r.ResellerAlternateKey, r.ResellerName,
         YEAR(f.OrderDate), c.CurrencyAlternateKey
ORDER BY OrderYear, CurrencyCode;
```

## What to record after each milestone

- **Decision:** What decision does this feature help a sales manager make?
- **Rule:** Which source fields and thresholds produce the result? Why?
- **Evidence:** Which SQL query can we rerun and which example should we see?
- **Review:** What can a person confirm that the data cannot?
- **Status:** What is implemented, what have we checked, and what remains open?

## Interview walkthrough

1. Start with the problem: a dealer can disappear from a filtered report and
   still be buying.
2. Show Finished Parts Shop and explain why checking all currencies changes
   the conclusion.
3. Walk one result from SQL Server through the FastAPI response to the React
   screen and the evidence it shows.
4. Explain what happens when the evidence is incomplete. An AI summary should
   say the reason is unknown and suggest what a manager can verify.
