# Dealer Follow-up

## FastAPI and React

The follow-up queue asks which dealers have gone quiet and are worth contacting.
The bundled SQLite database comes from these AdventureWorks source reports:

- `sql/01_dealer_activity_check.sql` compares USD-only and all-currency orders
  for Finished Parts Shop and returns the order numbers as evidence.
- `sql/02_dealer_reorder_cadence.sql` calculates the snapshot, dealer statuses,
  reorder gaps and prior USD gross profit.

Open the dashboard and choose **Open Finished Parts Shop**, then **Show orders
across currencies**. Open any dealer to see its order activity by
currency and territory. Overdue dealers and dealers with no observed orders
also show possible matches based on shared contact details.

### Dealer follow-up workflow

```mermaid
flowchart TD
    A["AdventureWorks<br/>Dealer records + order history"] --> B["Find dealers who missed their usual reorder window"]
    B --> C{"Does the same dealer ID<br/>have newer orders in any currency or territory?"}
    C -->|Yes| D["Still active<br/>Show the orders and where they appeared"]
    C -->|No| E{"Does another dealer record share<br/>a phone number or address?"}
    E -->|Possible match| F["Possible account change<br/>Show both records for a human to confirm"]
    E -->|No match found| G["No recent orders found<br/>Prioritize follow-up using past gross profit"]
    D --> H["AI drafts a summary based on the evidence"]
    F --> H
    G --> H
    H --> I["Sales manager reviews the evidence<br/>and records an outcome"]
```

In the app, SQL checks all currencies and territories before applying the
reorder threshold. In the example report, the join is
`FactResellerSales.ResellerKey = DimReseller.ResellerKey`. The cadence SQL
groups sales by `ResellerKey` and left joins those aggregates to `DimReseller`
so dealers with no orders still appear. The evidence report joins
`DimCurrency` and `DimSalesTerritory` on their respective dimension keys to
show where the orders appeared. A self-join on distinct reseller records
checks normalized phone numbers and addresses. A shared value gives Sales a
lead to verify before confirming an account change.

## Trends & Impact

Open the second dashboard view or choose **View dealer trends** from a queue
entry. The order chart counts distinct order numbers per month, adds zero-order
months, and lets you filter the chart and order list by currency. The cadence
chart always uses all currencies. It runs the queue rule for each historical
day and marks when the dealer first crosses the threshold for each overdue spell.

The USD profit table compares the latest 90 calendar days in the snapshot with
90 days ending on the equivalent date a year earlier. The ranking includes
dealers with USD profit records in either window. Dealer contributions
reconcile to the total using integer ten-thousandths of a dollar. Click a dealer
in the ranking to inspect their activity and cadence.

### Generate a follow-up draft

Put `OPENAI_API_KEY=your_key` in the root `.env` and restart FastAPI.
`OPENAI_MODEL` is optional and defaults to `gpt-5.4-mini`. Git ignores the
root `.env`. The API reads evidence from SQLite and sends the selected
dealer's figures, possible match indicators and any verified reviewer notes
when you click **Generate draft**. Raw phone and address fields stay in SQL
Server. Review the draft against the evidence, edit the summary as needed, and
record an outcome. The outcome is stored in this browser for the dealer and
snapshot date.

## Launch with Docker

Run this from the project root with Docker Desktop in Linux container mode:

```powershell
docker compose up --build -d
```

Open [the dashboard](http://127.0.0.1:8000) or
[the API docs](http://127.0.0.1:8000/docs). The image includes React, FastAPI
and a read-only SQLite copy of the selected AdventureWorks data. The queue
and evidence work immediately. To enable live drafts, add
`OPENAI_API_KEY=your_key` to an optional root `.env` and rerun
`docker compose up -d`. Docker supplies the key at runtime.

Use `docker compose logs app` to see startup errors, and
`docker compose down` to stop the app.

## Demo data

`data/dealer-demo.sqlite3` holds dealer names and IDs, dated order records with
currency and territory, USD gross profit at the order level, and the IDs and
flags for possible account matches. Profit is stored as integer ten-thousandths
of a dollar. The snapshot contains no raw phone numbers or street addresses.

The source is Microsoft's AdventureWorksDW2022 sample. The archived reports in
`sql/` can be used to compare results with SQL Server. The app runs
`sql/dealer_queue.sqlite.sql` against the bundled snapshot. The sample data
license is included in [the AdventureWorks license notice](data/ADVENTUREWORKS-LICENSE.txt).

### Rebuild the snapshot

This is only needed when refreshing the demo data. Restore AdventureWorksDW2022
in SQL Server, then run the following from the project root using Windows Python,
an installed Microsoft ODBC driver, and an account with read access.

```powershell
python -m pip install "pyodbc>=5.2,<6"
python scripts/export_dealer_demo.py --server 'localhost\MSSQLSERVER01'
docker compose up --build -d
```

The exporter groups product lines by dealer, order date, order number, currency
and territory before loading SQLite. It compares contact details in SQL Server
and exports the match flags and dealer IDs. The backup remains a local source file.

## Project layout

| Path | Purpose |
| --- | --- |
| `data/dealer-demo.sqlite3` | Read-only dealer snapshot shipped with the app |
| `scripts/export_dealer_demo.py` | One-time export from the restored sample |
| `sql/` | SQLite cadence query and SQL Server comparison reports |
| `backend/` | FastAPI routes and OpenAI draft generation |
| `frontend/` | React dealer queue and review screen |
| `Dockerfile` and `compose.yaml` | Image build and local launch |

## Next steps

- Add a shared as-of date to replay orders across the queue and the trends view.
- Test held-back cases covering currency changes, possible account changes, and dealers who stop ordering.
- Measure draft factual accuracy and time to an acceptable follow-up note.
