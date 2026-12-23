import React, { useState } from "react";

function TopMovements({ dealers, format }) {
  const top = [...dealers].filter((dealer) => dealer.change_units !== 0)
    .sort((a, b) => Math.abs(b.change_units) - Math.abs(a.change_units))
    .slice(0, 6);
  if (!top.length) return <p>No gross profit changes in these windows.</p>;
  const scale = Math.abs(top[0].change_units);

  return (
    <figure className="profit-chart">
      <figcaption>Largest gross profit movements</figcaption>
      <ul>
        {top.map((dealer) => (
          <li key={dealer.dealer_id}>
            <span>{dealer.name}</span>
            <span className="profit-axis" aria-hidden="true">
              <span className={dealer.change_units < 0 ? "decline" : "gain"}
                style={{ width: `${50 * Math.abs(dealer.change_units) / scale}%` }} />
            </span>
            <strong>{format(dealer.change_units)}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default function DealerProfit({ useApi, dealer, onSelectDealer }) {
  const { data, error } = useApi("/api/dealer-profit");
  const [currency, setCurrency] = useState("USD");
  const [sort, setSort] = useState("declines");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealer gross profit…</p>;

  const codes = Object.keys(data.currencies);
  const code = data.currencies[currency] ? currency : codes[0];
  const { dealers, totals } = data.currencies[code];
  const selected = dealers.find((row) => row.dealer_id === dealer?.DealerID);
  const ranked = sort === "declines" ? dealers : [...dealers].sort(
    (a, b) => b.change_units - a.change_units || a.dealer_id - b.dealer_id,
  );
  const money = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "code" });
  const movement = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "code", signDisplay: "exceptZero" });
  const formatMoney = (units) => money.format(units / 10000);
  const formatChange = (units) => movement.format(units / 10000);

  return (
    <section className="panel trend-panel" aria-labelledby="profit-heading">
      <h2 id="profit-heading">Gross profit by dealer</h2>
      <p className="coverage">
        {data.current.start} to {data.current.end} compared with {data.prior.start} to {data.prior.end}.
        Amounts use the sample’s daily rate and include only orders tagged with the selected currency.
      </p>
      {data.partial_history && <p role="status">The earlier comparison starts before the first order in the snapshot.</p>}
      <label className="trend-filter">
        Profit currency
        <select value={code} onChange={(event) => setCurrency(event.target.value)}>
          {codes.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <div className="metrics">
        <div className="metric"><span>Latest 90 days</span><strong>{formatMoney(totals.current_units)}</strong></div>
        <div className="metric"><span>Prior-year 90 days</span><strong>{formatMoney(totals.prior_units)}</strong></div>
        <div className="metric"><span>Total change</span><strong>{formatChange(totals.change_units)}</strong></div>
      </div>
      {dealer && (
        <p><strong>{dealer.Dealer}</strong> · {selected
          ? `${formatMoney(selected.current_units)} latest 90 days · ${formatMoney(selected.prior_units)} prior year · ${formatChange(selected.change_units)} change`
          : `No ${code} orders in either window.`}</p>
      )}
      <TopMovements dealers={dealers} format={formatChange} />
      {dealers.length > 0 && (
        <>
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
              <tbody>{ranked.map((row) => (
                <tr key={row.dealer_id}>
                  <th scope="row"><button type="button" className="table-link"
                    aria-current={row.dealer_id === dealer?.DealerID ? "true" : undefined}
                    onClick={() => onSelectDealer(row.dealer_id)}>{row.name}</button></th>
                  <td>{formatMoney(row.current_units)}</td>
                  <td>{formatMoney(row.prior_units)}</td>
                  <td>{formatChange(row.change_units)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
