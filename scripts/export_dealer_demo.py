"""Export the reseller-only snapshot from a restored AdventureWorksDW2022."""

import argparse
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

import pyodbc

ROOT = Path(__file__).resolve().parents[1]

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE dealers (
    dealer_id INTEGER PRIMARY KEY,
    dealer_code TEXT NOT NULL,
    name TEXT NOT NULL
);
CREATE TABLE orders (
    dealer_id INTEGER NOT NULL REFERENCES dealers,
    order_date TEXT NOT NULL,
    order_number TEXT NOT NULL,
    currency TEXT NOT NULL,
    territory TEXT NOT NULL,
    profit_units INTEGER NOT NULL,
    PRIMARY KEY (dealer_id, order_date, order_number, currency, territory)
) WITHOUT ROWID;
CREATE TABLE account_matches (
    dealer_id INTEGER NOT NULL REFERENCES dealers,
    candidate_id INTEGER NOT NULL REFERENCES dealers,
    phone_match INTEGER NOT NULL,
    address_match INTEGER NOT NULL,
    PRIMARY KEY (dealer_id, candidate_id)
) WITHOUT ROWID;
"""

ORDERS = """
SELECT f.ResellerKey, CONVERT(char(10), CAST(f.OrderDate AS date), 23),
       f.SalesOrderNumber, COALESCE(c.CurrencyAlternateKey, ''),
       COALESCE(t.SalesTerritoryRegion, ''),
       CONVERT(bigint, ROUND(SUM(f.SalesAmount - f.TotalProductCost)
               / CONVERT(decimal(18, 12), x.EndOfDayRate) * 10000, 0))
FROM dbo.FactResellerSales AS f
LEFT JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey
LEFT JOIN dbo.DimSalesTerritory AS t ON t.SalesTerritoryKey = f.SalesTerritoryKey
JOIN dbo.FactCurrencyRate AS x ON x.CurrencyKey = f.CurrencyKey AND x.DateKey = f.OrderDateKey
GROUP BY f.ResellerKey, CAST(f.OrderDate AS date), f.SalesOrderNumber,
         c.CurrencyAlternateKey, t.SalesTerritoryRegion, x.EndOfDayRate
"""

INVALID_FINANCIAL_LINES = """
SELECT COUNT_BIG(*) FROM dbo.FactResellerSales AS f
LEFT JOIN dbo.DimCurrency AS c ON c.CurrencyKey = f.CurrencyKey
LEFT JOIN dbo.FactCurrencyRate AS x ON x.CurrencyKey = f.CurrencyKey AND x.DateKey = f.OrderDateKey
WHERE NULLIF(TRIM(c.CurrencyAlternateKey), '') IS NULL OR x.EndOfDayRate IS NULL
   OR x.EndOfDayRate <= 0 OR f.SalesAmount IS NULL OR f.TotalProductCost IS NULL
"""

# Compare contact fields in SQL Server and export only the resulting flags.
MATCHES = """
WITH Contacts AS (
    SELECT r.ResellerKey, r.GeographyKey, g.PostalCode,
           NULLIF(REPLACE(TRANSLATE(TRIM(r.Phone), '()+.-', '     '), ' ', ''), '') AS PhoneKey,
           NULLIF(UPPER(REPLACE(TRANSLATE(TRIM(r.AddressLine1), ',.-', '   '), ' ', '')), '') AS StreetKey,
           NULLIF(UPPER(REPLACE(TRANSLATE(TRIM(r.AddressLine2), ',.-', '   '), ' ', '')), '') AS UnitKey
    FROM dbo.DimReseller AS r
    LEFT JOIN dbo.DimGeography AS g ON g.GeographyKey = r.GeographyKey
),
Pairs AS (
    SELECT a.ResellerKey AS DealerID, b.ResellerKey AS CandidateID,
           CASE WHEN a.PhoneKey = b.PhoneKey THEN 1 ELSE 0 END AS PhoneMatch,
           CASE WHEN a.StreetKey = b.StreetKey
                     AND a.GeographyKey = b.GeographyKey AND a.PostalCode = b.PostalCode
                     AND COALESCE(a.UnitKey, '') = COALESCE(b.UnitKey, '')
                THEN 1 ELSE 0 END AS AddressMatch
    FROM Contacts AS a
    JOIN Contacts AS b ON a.ResellerKey <> b.ResellerKey
)
SELECT DealerID, CandidateID, PhoneMatch, AddressMatch
FROM Pairs
WHERE PhoneMatch = 1 OR AddressMatch = 1
"""


def export(server: str, output: Path, driver: str):
    settings = {
        "DRIVER": driver,
        "SERVER": server,
        "DATABASE": "AdventureWorksDW2022",
        "Trusted_Connection": "yes",
        "Encrypt": "yes",
        "TrustServerCertificate": "yes",
    }
    connection_string = ";".join(
        name + "={" + value.replace("}", "}}") + "}" for name, value in settings.items()
    )
    queries = (
        ("dealers", "SELECT ResellerKey, ResellerAlternateKey, ResellerName FROM dbo.DimReseller", 3),
        ("orders", ORDERS, 6),
        ("account_matches", MATCHES, 4),
    )
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        staged = Path(temp) / output.name
        with closing(sqlite3.connect(staged)) as target:
            target.executescript(SCHEMA)
            with closing(pyodbc.connect(connection_string, timeout=5)) as source, target:
                cursor = source.cursor()
                if cursor.execute(INVALID_FINANCIAL_LINES).fetchone()[0]:
                    raise RuntimeError("Order lines have missing financial inputs or invalid exchange rates")
                for table, query, width in queries:
                    placeholders = ", ".join("?" for _ in range(width))
                    rows = cursor.execute(query).fetchall()
                    target.executemany(f"INSERT INTO {table} VALUES ({placeholders})", map(tuple, rows))
                    print(f"{table}: {len(rows):,}")
            if target.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise RuntimeError("SQLite integrity check failed")
        staged.replace(output)
    print(f"Written {output.name} ({output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--server", default=r"localhost\MSSQLSERVER01")
    parser.add_argument("--driver", default="ODBC Driver 17 for SQL Server")
    parser.add_argument("--output", type=Path, default=ROOT / "data" / "dealer-demo.sqlite3")
    args = parser.parse_args()
    export(args.server, args.output, args.driver)
