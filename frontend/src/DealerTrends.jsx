import React, { useMemo, useState } from "react";
import DealerPicker from "./DealerPicker.jsx";
import DealerProfit from "./DealerProfit.jsx";
import TrendChart from "./TrendChart.jsx";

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

export default function DealerTrends({ useApi, dealerID, onSelectDealer }) {
  const { data: queue, error: queueError } = useApi("/api/dealer-queue");
  const { data, error } = useApi(`/api/dealers/${dealerID}/trends`);
  const dealers = useMemo(() => [...(queue?.dealers ?? [])].sort(
    (a, b) => a.Dealer.localeCompare(b.Dealer) || a.DealerID - b.DealerID
  ), [queue]);
  const selected = dealers.find((dealer) => dealer.DealerID === dealerID);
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
      <DealerProfit useApi={useApi} dealer={selected} onSelectDealer={(id) => {
        onSelectDealer(id);
        window.scrollTo({ top: 0 });
      }} />
    </>
  );
}
