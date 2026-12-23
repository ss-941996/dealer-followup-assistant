import React, { useMemo, useState } from "react";
import DealerPicker from "./DealerPicker.jsx";
import TrendChart from "./TrendChart.jsx";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const signedCurrency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", signDisplay: "exceptZero" });
const money = (units) => currency.format(units / 10000);
const movement = (units) => signedCurrency.format(units / 10000);
const orderSeries = [{ key: "count", label: "Orders", color: "#245c53" }];
const cadenceSeries = [
  { key: "days_since_order", label: "Days since last order", color: "#245c53" },
  { key: "threshold", label: "Follow-up threshold", color: "#7152a1", dashed: true },
];

function monthlyCounts(orders, firstDate, cutoff) {
  const counts = new Map();
  for (const order of orders) {
    const month = order.order_date.slice(0, 7);
    if (!counts.has(month)) counts.set(month, new Set());
    counts.get(month).add(order.order_number);
  }
  const points = [];
  const date = new Date(`${firstDate.slice(0, 7)}-01T00:00:00Z`);
  while (date.toISOString().slice(0, 7) <= cutoff.slice(0, 7)) {
    const iso = date.toISOString().slice(0, 10);
    points.push({ date: iso, count: counts.get(iso.slice(0, 7))?.size ?? 0 });
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  return points;
}

function OrderHistory({ data }) {
  const [filter, setFilter] = useState("all");
  const codes = [...new Set(data.orders.map((order) => order.currency))].sort();
  const visible = useMemo(() => filter === "all" ? data.orders : data.orders.filter(
    (order) => order.currency === filter
  ), [data.orders, filter]);
  const firstDate = data.orders[0]?.order_date;
  const points = useMemo(() => firstDate ? monthlyCounts(
    visible, firstDate, data.as_of_date
  ) : [], [visible, firstDate, data.as_of_date]);

  return (
    <section className="panel trend-panel" aria-labelledby="order-history-heading">
      <h2 id="order-history-heading">Order history</h2>
      {firstDate ? (
        <>
          <label className="trend-filter">
            Order currency
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All currencies</option>
              {codes.map((code) => <option value={code} key={code}>{code || "Unknown"}</option>)}
            </select>
          </label>
          <TrendChart points={points} series={orderSeries} unit="orders" monthly />
          <p className="coverage">Monthly counts include orders through {data.as_of_date}.</p>
          <div className="table-scroll order-history-table">
            <table>
              <thead><tr><th scope="col">Order</th><th scope="col">Date</th><th scope="col">Currency</th></tr></thead>
              <tbody>{[...visible].reverse().map((order) => (
                <tr key={JSON.stringify([order.order_number, order.order_date, order.currency])}>
                  <th scope="row">{order.order_number}</th>
                  <td>{order.order_date}</td><td>{order.currency || "Unknown"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      ) : <p>No orders found for this dealer.</p>}
    </section>
  );
}

function Cadence({ data }) {
  const alerts = data.cadence.filter((point) => point.became_overdue);
  const latest = alerts.at(-1);
  return (
    <section className="panel trend-panel" aria-labelledby="cadence-heading">
      <h2 id="cadence-heading">When follow-up was triggered</h2>
      {data.cadence.length > 0 ? (
        <>
          <TrendChart points={data.cadence} series={cadenceSeries} unit="days" markAlerts />
          <p>
            {latest
              ? `Latest trigger on ${latest.date}, after ${latest.days_since_order} days without an order (threshold ${latest.threshold} days).`
              : "No follow-up threshold was crossed in the observed history."}
          </p>
          <p className="coverage">All currencies count toward cadence. Each date uses the orders recorded through that day. A threshold appears after at least three gaps in the preceding 24 months.</p>
        </>
      ) : <p>Cadence is unavailable without an observed order.</p>}
    </section>
  );
}

function ProfitImpact({ useApi, dealer, onSelectDealer }) {
  const { data, error } = useApi("/api/dealer-impact");
  const [sort, setSort] = useState("declines");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading USD gross profit…</p>;
  const ranked = sort === "declines" ? data.dealers : [...data.dealers].sort(
    (a, b) => b.change_units - a.change_units || a.dealer_id - b.dealer_id
  );
  const selectedImpact = data.dealers.find((row) => row.dealer_id === dealer?.DealerID);
  return (
    <section className="panel trend-panel" aria-labelledby="impact-heading">
      <h2 id="impact-heading">USD gross profit by dealer</h2>
      <p className="coverage">
        {data.current.start} to {data.current.end} compared with {data.prior_year.start} to {data.prior_year.end}. Both windows cover 90 calendar days.
      </p>
      {data.partial_history && <p role="status">The earlier comparison window starts before the first order in the snapshot.</p>}
      {dealer && (
        <div className="selected-impact">
          <h3>{dealer.Dealer}</h3>
          {selectedImpact ? (
            <p>{money(selectedImpact.current_units)} in the latest 90 days · {money(selectedImpact.previous_units)} a year earlier · {movement(selectedImpact.change_units)} change</p>
          ) : <p>No USD gross profit recorded in either comparison window.</p>}
        </div>
      )}
      <h3>All dealers</h3>
      <div className="metrics impact-metrics">
        <div className="metric"><span>Latest 90 days</span><strong>{money(data.totals.current_units)}</strong></div>
        <div className="metric"><span>Prior-year 90 days</span><strong>{money(data.totals.previous_units)}</strong></div>
        <div className="metric"><span>Total change</span><strong className={data.totals.change_units < 0 ? "decline" : "gain"}>
          {movement(data.totals.change_units)}
        </strong></div>
      </div>
      <label className="trend-filter">
        Rank by
        <select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="declines">Largest declines first</option>
          <option value="gains">Largest gains first</option>
        </select>
      </label>
      <div className="table-scroll">
        <table>
          <thead><tr><th scope="col">Dealer</th><th scope="col">Latest 90 days</th><th scope="col">Prior-year 90 days</th><th scope="col">Change</th></tr></thead>
          <tbody>{ranked.map((dealer) => (
            <tr key={dealer.dealer_id}>
              <th scope="row"><button type="button" className="table-link" aria-current={dealer.dealer_id === selectedImpact?.dealer_id ? "true" : undefined} onClick={() => onSelectDealer(dealer.dealer_id)}>{dealer.name}</button></th>
              <td>{money(dealer.current_units)}</td><td>{money(dealer.previous_units)}</td>
              <td className={dealer.change_units < 0 ? "decline" : dealer.change_units > 0 ? "gain" : ""}>{movement(dealer.change_units)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function DealerTrends({ useApi, dealerID, onSelectDealer }) {
  const { data: queue, error: queueError } = useApi("/api/dealer-queue");
  const { data, error } = useApi(`/api/dealers/${dealerID}/trends`);
  const dealers = useMemo(() => [...(queue?.dealers ?? [])].sort(
    (a, b) => a.Dealer.localeCompare(b.Dealer) || a.DealerID - b.DealerID
  ), [queue]);
  const selectedDealer = dealers.find((dealer) => dealer.DealerID === dealerID);
  return (
    <>
      <div className="queue-filters">
        {queue && <DealerPicker dealers={dealers} dealerID={dealerID} onSelectDealer={onSelectDealer} />}
      </div>
      {(error || queueError) && <p role="alert">{error || queueError}</p>}
      {!data && !error && <p role="status">Loading dealer trends…</p>}
      {data && (
        <>
          <p className="coverage">{data.dealer.name} · Data through {data.as_of_date}</p>
          <div className="details trends-grid">
            <OrderHistory key={dealerID} data={data} />
            <Cadence key={`cadence-${dealerID}`} data={data} />
          </div>
        </>
      )}
      <ProfitImpact useApi={useApi} dealer={selectedDealer} onSelectDealer={(id) => {
        onSelectDealer(id);
        window.scrollTo({ top: 0 });
      }} />
    </>
  );
}
