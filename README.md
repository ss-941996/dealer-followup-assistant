# Dealer Profit Review

A local Finance demo for comparing order margins on AdventureWorks sales to
dealers, tracing movements to orders, and preparing commentary for human review. The app uses a
bundled, read-only snapshot of Microsoft's AdventureWorksDW2022 sample data.

## Run locally

From the repository root, with Docker Desktop running in Linux container mode:

```powershell
docker compose up --build -d
```

Open [the platform](http://127.0.0.1:8000) or
[the API docs](http://127.0.0.1:8000/docs). The platform opens directly on
**Dealer Trends**. The sidebar lists **Dealer Trends**, **Order Review**,
and **Dealer Library** in that order. All three tabs work without an OpenAI key.

Use `docker compose logs app` to see startup errors and
`docker compose down` to stop the app.

## Dealer Trends

- **Overall trends:** Choose **Monthly** or **Yearly**, a recorded currency,
  and a reporting period. Compare it with the same period last year, the
  previous period, or a specific earlier period. The default is **EUR,
  October 2013 vs October 2012**. The overview shows order margin
  and order counts for both periods side by side. Separate pies break down
  amounts above and below product cost for the
  reporting period. A period at the edge of the snapshot may be incomplete.
- **Dealer contributions:** The table follows the Overall currency and time
  period by default. Its own filters let you choose another currency or use
  **Monthly**, **Yearly**, or **All recorded history**. For month and year
  comparisons, the change is reporting-period gross profit minus comparison-period
  gross profit. The dealer rows reconcile to the total for that table's
  selection. All recorded history shows cumulative gross profit and distinct
  order counts by dealer in the selected currency without a comparison.
  Sort by dealer name, most orders, highest order margin, or largest margin change
  when a comparison is available.
- **Dealer history:** Select a dealer in the contribution table or search
  directly in the history section. The line charts start with yearly data and
  also support monthly detail. Order volume counts distinct orders across all
  recorded currencies. Gross profit uses one of that dealer's recorded
  currencies. The Overall filters do not limit this history.

## Order Review

1. **Pick the dealer and reporting period.** Search for a dealer or choose
   **Review dealer** from its library profile. A direct link loads that dealer
   immediately. The review defaults to **All recorded history** and one of the
   dealer's recorded currencies, preferring EUR when available. Choose a year,
   quarter, or month to narrow the review.
2. **Check the figures and supporting orders.** The gross profit and order
   count at the top use the selected currency. The all-history order table
   shows every recorded order for the dealer, labeled by currency. Narrowing
   the period limits the table to the selected currency and period. A prior-year
   comparison appears when both periods fit inside the snapshot coverage.
3. **Generate or write commentary.** Generate a draft from the selected dealer's
   figures and dates, or write your own. With an OpenAI key, FastAPI uses the
   Responses API to request structured commentary and any question to verify.
   Without a key, the app fills a template with the calculated figures. If an
   AI request fails, the order evidence and manual editor remain available.
4. **Review and copy.** Check the text against the figures, edit it and approve
   it before copying. Editing or changing the dealer, currency, or reporting
   period clears approval.

### Enable OpenAI drafts

Create a root `.env` with your own API key. To use GPT-6 Luna, set:

```dotenv
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-6-luna
```

Git ignores the root `.env`. Docker Compose passes its settings at runtime.
After adding or changing the variables, recreate the app container:

```powershell
docker compose up -d --force-recreate
```

`OPENAI_MODEL` is optional. The code falls back to `gpt-5.4-mini` when it is
unset. Set it explicitly to a model available to your API project. The review
sends the dealer name, currency, date range, calculated gross profit and order
counts, plus comparison figures when available. It does not send the full
order table or contact details.

## Dealer Library

The library opens on a vertical **A-Z index**. Expand a letter to see all
dealers whose names start with it, then expand a dealer for its account code,
last order, recorded currencies, full order list, and possible account matches.
Search across names, IDs, and account codes, or filter by recorded currency.
**Review dealer** and **View trends** both carry the selected dealer into the
next tab.

## Demo walkthrough

1. Start on **Dealer Trends** with the default EUR comparison. Sales less
   product cost totaled EUR 1,212.6964 in October 2012 and EUR -3,350.8861
   in October 2013. Recorded orders rose from 2 to 15.
2. Use **Dealer contributions** to see how individual dealers add up to that
   movement. Switch **Time period** to **All recorded history** to see
   cumulative contributions in the selected currency.
3. In **Dealer Library**, search for **Action Bicycle Specialists** (dealer
   448) and choose **Review dealer**. The review opens with its four GBP
   orders. Narrow the reporting period, check the evidence, and draft, edit,
   approve, and copy the commentary.

## Data and calculations

The bundled database covers orders from **December 29, 2010 to November 29,
2013**. The snapshot contains 701 dealer records and 3,796 order records.

| SQLite table | Data |
| --- | --- |
| `dealers` | Dealer ID, account code, and name |
| `orders` | Dealer ID, order number, date, currency, territory, and gross profit |
| `account_matches` | Dealer IDs and shared phone or address flags for possible matches |

Order margin is AdventureWorks' recorded sales amount minus its recorded total
product cost on orders to dealers, shown as a currency amount. It does not
measure a dealer's own earnings.
Amounts are stored as integer ten-thousandths of a currency unit. The app
sums and compares amounts within the recorded currency. It does not convert
currencies at runtime or combine different currencies into one profit total.
The snapshot supports gross profit, order counts, and comparisons. It does
not provide sales revenue, quantities ordered, budget figures, raw phone
numbers, or street addresses. A possible account match needs human verification.

### Rebuild the snapshot

The bundled data is enough to run the app. To rebuild it, restore
AdventureWorksDW2022 in SQL Server and use Windows Python, a Microsoft ODBC
driver, and an account with read access:

```powershell
python -m pip install "pyodbc>=5.2,<6"
python scripts/export_dealer_demo.py --server 'localhost\MSSQLSERVER01'
docker compose up --build -d
```

The exporter groups source product lines by dealer, date, order, currency, and
territory. It calculates gross profit in the recorded order currency using the
sample's order-date rates and exports only match flags and dealer IDs for
contact comparisons. See the [AdventureWorks license](data/ADVENTUREWORKS-LICENSE.txt).

## Project layout

| Path | Purpose |
| --- | --- |
| `frontend/src/` | React sidebar, trends and charts, review editor, and dealer library |
| `backend/dealer_analytics.py` | Dealer profiles, library, and period contribution rollups |
| `backend/dealer_review.py` | Dealer evidence, reporting-period comparisons, and draft requests |
| `backend/dealer_draft.py` | Shared OpenAI Responses API integration |
| `data/dealer-demo.sqlite3` | Read-only demo snapshot |
| `scripts/export_dealer_demo.py` | Rebuilds the snapshot from SQL Server |
| `sql/` | Source reports and earlier follow-up queries. The earlier follow-up API remains available in the API docs. |
| `Dockerfile` and `compose.yaml` | Container build and local launch |

## Deploy on Railway

Connect the GitHub repository as a Railway service. It can build from the root
`Dockerfile`, and the app listens on the port Railway supplies. Generate a
public domain in the service's networking settings. The public demo can use
the bundled data and template drafting without uploading your local `.env`.
