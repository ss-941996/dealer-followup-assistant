import React, { useState } from "react";
import DealerReview from "./DealerReview";

const days = (value) => value == null ? "—" : `${value} days`;
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function ExampleOrders({ useApi }) {
  const { data, error } = useApi("/api/dealer-activity-example");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading example orders…</p>;
  const summary = data.summary[0];
  if (!summary) return <p>The example dealer is missing from this database.</p>;

  return (
    <div>
      <p>
        In the 2013 review period, the USD filter found {summary.CurrentUSDOrders} orders.
        Across all currencies the same dealer ID had {summary.CurrentAllOrders} orders,
        compared with {summary.PriorAllOrders} in the 2012 review period.
      </p>
      <div className="table-scroll">
        <table>
          <thead><tr><th scope="col">Order</th><th scope="col">Date</th><th scope="col">Currency</th></tr></thead>
          <tbody>{data.orders.map((order) => (
            <tr key={`${order.DealerID}-${order.SalesOrderNumber}-${order.CurrencyCode}`}>
              <th scope="row">{order.SalesOrderNumber}</th>
              <td>{order.OrderDate}</td>
              <td>{order.CurrencyCode ?? "Unknown"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

function DealerEvidence({ dealer, settings, useApi, onViewTrends }) {
  const [showExample, setShowExample] = useState(false);
  return (
    <section className="panel evidence" aria-labelledby="dealer-evidence">
      <h2 id="dealer-evidence">{dealer.Dealer}</h2>
      <p>Dealer {dealer.DealerID} · {dealer.ActivityStatus}</p>
      <dl>
        <div><dt>Last order</dt><dd>{dealer.LastOrderDate ?? "No observed orders"}</dd></div>
        <div><dt>Time since last order</dt><dd>{days(dealer.DaysSinceOrder)}</dd></div>
        <div><dt>Median reorder gap</dt><dd>{days(dealer.MedianGapDays)}</dd></div>
        <div><dt>Observed gaps</dt><dd>{dealer.ObservedGaps}</dd></div>
        <div><dt>Alert threshold</dt><dd>{days(dealer.AlertAfterDays)}</dd></div>
      </dl>
      {dealer.AlertAfterDays != null ? (
        <p>The alert threshold is the larger of the median gap plus {settings.MinimumGraceDays} days
          or the median gap multiplied by {settings.GapMultiplier}.</p>
      ) : (
        <p>We need at least {settings.MinimumGaps} recorded gaps between buying dates to set a threshold.</p>
      )}
      {dealer.DaysPastThreshold != null && <p>Reason for inactivity is unknown. Follow up with the dealer.</p>}
      <button type="button" onClick={() => onViewTrends(dealer.DealerID)}>View dealer trends</button>
      {dealer.DealerID === 686 && (
        <>
          <button type="button" aria-expanded={showExample} onClick={() => setShowExample(!showExample)}>
            {showExample ? "Hide currency comparison" : "Show orders across currencies"}
          </button>
          {showExample && <ExampleOrders useApi={useApi} />}
        </>
      )}
      <DealerReview dealerID={dealer.DealerID} snapshot={settings.AsOfDate} useApi={useApi} />
    </section>
  );
}

export default function DealerQueue({ useApi, dealerID, onSelectDealer, onViewTrends }) {
  const { data, error } = useApi("/api/dealer-queue");
  const [status, setStatus] = useState("Overdue for follow-up");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("overdue");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Calculating reorder cadence…</p>;

  const term = search.trim().toLowerCase();
  const visible = data.dealers.filter((dealer) =>
    (!status || dealer.ActivityStatus === status)
    && (dealer.Dealer.toLowerCase().includes(term) || String(dealer.DealerID).includes(term)),
  );
  if (sort === "profit") {
    visible.sort((a, b) => (b.PriorUSDGrossProfit ?? -Infinity) - (a.PriorUSDGrossProfit ?? -Infinity));
  }
  const selected = data.dealers.find((dealer) => dealer.DealerID === dealerID);

  return (
    <>
      <p className="coverage">Snapshot as of {data.settings.AsOfDate} · Buying history since {data.settings.HistoryStart}</p>
      <div className="metrics">
        {data.counts.map((row) => (
          <div className="metric" key={row.ActivityStatus}>
            <span>{row.ActivityStatus}</span><strong>{row.Dealers}</strong>
          </div>
        ))}
      </div>
      <div className="queue-filters">
        <label>Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {data.counts.map((row) => <option key={row.ActivityStatus}>{row.ActivityStatus}</option>)}
          </select>
        </label>
        <label>Dealer name or ID
          <input value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label>Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="overdue">Days past threshold</option>
            <option value="profit">Prior USD gross profit</option>
          </select>
        </label>
        <button type="button" onClick={() => { setStatus(""); setSearch("Finished Parts Shop"); onSelectDealer(686); }}>
          Open Finished Parts Shop
        </button>
      </div>
      {selected && <DealerEvidence key={selected.DealerID} dealer={selected} settings={data.settings} useApi={useApi} onViewTrends={onViewTrends} />}
      <section className="panel">
        <h2>Dealer queue ({visible.length})</h2>
        <p className="coverage">Gross profit uses only USD orders in the 365 days ending on each dealer’s last observed order.</p>
        {visible.length === 0 ? <p>No dealers match these filters.</p> : (
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Dealer</th><th scope="col">Status</th><th scope="col">Last order</th><th scope="col">Days past threshold</th><th scope="col">Prior USD gross profit</th></tr></thead>
              <tbody>{visible.map((dealer) => (
                <tr key={dealer.DealerID}>
                  <th scope="row"><button type="button" className="table-link" aria-current={dealer.DealerID === dealerID ? "true" : undefined} onClick={() => onSelectDealer(dealer.DealerID)}>{dealer.Dealer}</button></th>
                  <td>{dealer.ActivityStatus}</td>
                  <td>{dealer.LastOrderDate ?? "—"}</td>
                  <td>{dealer.DaysPastThreshold ?? "—"}</td>
                  <td>{dealer.PriorUSDGrossProfit == null ? "—" : usd.format(dealer.PriorUSDGrossProfit)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
