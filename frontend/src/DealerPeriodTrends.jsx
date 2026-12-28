import React, { useRef, useState } from "react";
import DealerPicker from "./DealerPicker.jsx";
import TrendChart from "./TrendChart.jsx";

const periodMonths = { month: 1, year: 12 };
const colors = ["#245c53", "#377aa4", "#8261aa", "#bd8139", "#647963", "#a0aaa6"];
const profitSeries = [{ key: "profit", label: "Gross profit", color: "#245c53" }];
const orderSeries = [{ key: "orders", label: "Orders", color: "#377aa4" }];
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const monthFormat = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en", { month: "short", year: "2-digit", timeZone: "UTC" });
const amount = new Intl.NumberFormat("en", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

function formatMoney(units, currency) {
  return (units < 0 ? "-" : "") + currency + "\u00a0" + amount.format(Math.abs(units) / 10000);
}

function periodStart(date, grain) {
  const [year, month] = date.split("-");
  return grain === "year" ? year : year + "-" + month;
}

function shiftPeriod(period, grain, months) {
  const date = new Date((grain === "year" ? period + "-01" : period) + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + months);
  return periodStart(date.toISOString(), grain);
}

function periodLabel(period, grain) {
  if (grain === "month") return monthFormat.format(new Date(period + "-01T00:00:00Z"));
  return period;
}

function contributionTotals(rows, currency, period, prior) {
  const byDealer = new Map();
  for (const row of rows) {
    if (row.currency !== currency || (row.period !== period && row.period !== prior)) continue;
    const dealer = byDealer.get(row.id) ?? { id: row.id, name: row.name, orders: 0, priorOrders: 0, current: 0, prior: 0 };
    if (row.period === period) {
      dealer.orders = row.order_count;
      dealer.current = row.profit;
    } else {
      dealer.priorOrders = row.order_count;
      dealer.prior = row.profit;
    }
    byDealer.set(row.id, dealer);
  }
  const contributions = Array.from(byDealer.values(), (row) => ({ ...row, change: row.current - row.prior }));
  const totals = contributions.reduce((sum, row) => ({
    current: sum.current + row.current, prior: sum.prior + row.prior,
    orders: sum.orders + row.orders, priorOrders: sum.priorOrders + row.priorOrders,
  }), { current: 0, prior: 0, orders: 0, priorOrders: 0 });
  return { contributions, totals };
}

function ContributionPie({ title, rows, negative, money }) {
  const entries = rows.filter((row) => negative ? row.current < 0 : row.current > 0)
    .sort((a, b) => Math.abs(b.current) - Math.abs(a.current) || a.id - b.id);
  if (!entries.length) return <div><h3>{title}</h3><p>None in this period.</p></div>;
  const total = entries.reduce((sum, row) => sum + Math.abs(row.current), 0);
  const slices = entries.slice(0, 5);
  if (entries.length > 5) {
    slices.push({ id: "other", name: "Other dealers", current: entries.slice(5).reduce((sum, row) => sum + row.current, 0) });
  }
  let end = 0;
  const fill = slices.map((row, index) => {
    const start = end;
    end += Math.abs(row.current) / total * 100;
    return colors[index] + " " + start + "% " + Math.min(end, 100) + "%";
  }).join(", ");
  return (
    <div>
      <h3>{title} · {money(negative ? -total : total)}</h3>
      <div className="contribution-chart">
        <div className="contribution-pie" aria-hidden="true" style={{ background: "conic-gradient(" + fill + ")" }} />
        <ul className="pie-legend">
          {slices.map((row, index) => (
            <li key={row.id}><span className="pie-key" aria-hidden="true" style={{ background: colors[index] }} />
              <span>{row.name}</span><strong>{(Math.abs(row.current) / total * 100).toFixed(1)}%</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function DealerHistory({ useApi, dealerId }) {
  const { data, error } = useApi("/api/dealer-library/" + dealerId);
  const [grain, setGrain] = useState("year");
  const [profitCurrency, setProfitCurrency] = useState(null);
  if (error || !data) return <p role={error ? "alert" : "status"}>{error ?? "Loading dealer history…"}</p>;
  if (!data.orders.length) return <p>{data.name} has no recorded orders in this snapshot.</p>;

  const currencies = [...new Set(data.orders.map((order) => order.currency))].sort();
  const currency = profitCurrency ?? (currencies.includes("EUR") ? "EUR" : currencies[0]);
  const firstOrder = data.orders.at(-1).order_date;
  const lastOrder = data.orders[0].order_date;
  const first = periodStart(firstOrder, grain);
  const last = periodStart(lastOrder, grain);
  const byPeriod = new Map();
  const distinctOrders = new Set();
  let totalProfit = 0;
  for (const order of data.orders) {
    const period = periodStart(order.order_date, grain);
    const group = byPeriod.get(period) ?? { orders: new Set(), profit: 0 };
    group.orders.add(order.order_number);
    distinctOrders.add(order.order_number);
    if (order.currency === currency) {
      group.profit += order.profit_units;
      totalProfit += order.profit_units;
    }
    byPeriod.set(period, group);
  }
  const points = [];
  for (let date = first; date <= last; date = shiftPeriod(date, grain, periodMonths[grain])) {
    const group = byPeriod.get(date);
    points.push({ date, profit: (group?.profit ?? 0) / 10000, orders: group?.orders.size ?? 0 });
  }
  const label = (period) => periodLabel(period, grain);
  const axisLabel = (period) => grain === "month"
    ? shortMonth.format(new Date(period + "-01T00:00:00Z")) : label(period);
  const money = (units) => formatMoney(units, currency);
  return (
    <>
      <p><strong>{data.name}</strong> · {distinctOrders.size} recorded orders across all currencies · {firstOrder} to {lastOrder}</p>
      <div className="queue-filters trend-controls">
        <label>Dealer history interval
          <select value={grain} onChange={(event) => setGrain(event.target.value)}>
            <option value="year">Yearly</option>
            <option value="month">Monthly</option>
          </select>
        </label>
        <label>Gross profit currency
          <select value={currency} onChange={(event) => setProfitCurrency(event.target.value)}>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
      </div>
      <div className="details trend-lines">
        <section>
          <h3>Order volume · all currencies</h3>
          <TrendChart key={grain + "/orders"} points={points} series={orderSeries} periodLabel={axisLabel} unit="recorded" />
        </section>
        <section>
          <h3>Gross profit · {money(totalProfit)} total</h3>
          <TrendChart key={grain + "/" + currency} points={points} series={profitSeries} periodLabel={axisLabel}
            formatValue={(value) => money(Math.round(value * 10000))} formatAxis={(value) => compact.format(value)} />
        </section>
      </div>
      <details>
        <summary>View period figures</summary>
        <div className="table-scroll"><table>
          <thead><tr><th>Period</th><th>Orders (all currencies)</th><th>Gross profit ({currency})</th></tr></thead>
          <tbody>{[...points].reverse().map((point) => (
            <tr key={point.date}><th scope="row">{label(point.date)}</th><td>{point.orders}</td>
              <td>{money(byPeriod.get(point.date)?.profit ?? 0)}</td></tr>
          ))}</tbody>
        </table></div>
      </details>
    </>
  );
}

function DealerContributions({ useApi, overall, currencies, dealerId, onInspectDealer, filters, setFilters }) {
  const { scope = "overall", currencyChoice = null, selectedPeriod = null, selectedPrior = null, sort = "change" } = filters;
  const update = (values) => setFilters((current) => ({ ...current, ...values }));
  const { data: scopedData, error } = useApi(scope === "overall" ? null : "/api/dealer-period-trends?grain=" + scope);
  const data = scope === "overall" ? overall.data : scopedData;
  const grain = scope === "overall" ? overall.grain : scope;
  const currency = currencyChoice ?? overall.currency;
  const periods = [];
  if (data && scope !== "overall" && scope !== "all") {
    const first = periodStart(data.coverage.first_order, grain);
    const last = periodStart(data.coverage.last_order, grain);
    for (let mark = first; mark <= last; mark = shiftPeriod(mark, grain, periodMonths[grain])) periods.unshift(mark);
  }
  const period = scope === "all" ? "all" : scope === "overall" ? overall.period
    : periods.includes(selectedPeriod) ? selectedPeriod : periods[1] ?? periods[0];
  const earlier = periods.filter((value) => value < period);
  const lastYear = earlier.length ? shiftPeriod(period, grain, -12) : null;
  const prior = scope === "overall" ? overall.prior : earlier.includes(selectedPrior) ? selectedPrior
    : earlier.includes(lastYear) ? lastYear : earlier[0] ?? null;
  const { contributions, totals } = contributionTotals(data?.rows ?? [], currency, period, prior);
  const effectiveSort = sort === "change" && !prior ? "profit" : sort;
  const sorted = contributions.sort((a, b) => {
    const byName = a.name.localeCompare(b.name) || a.id - b.id;
    if (effectiveSort === "orders") return b.orders - a.orders || byName;
    if (effectiveSort === "profit") return b.current - a.current || byName;
    if (effectiveSort === "change") return Math.abs(b.change) - Math.abs(a.change) || byName;
    return byName;
  });
  const money = (units) => formatMoney(units, currency);
  return (
    <section className="panel">
      <h2>Dealer contributions</h2>
      <div className="queue-filters trend-controls">
        <label>Currency
          <select value={currencyChoice ?? ""} onChange={(event) => update({ currencyChoice: event.target.value || null })}>
            <option value="">Match Overall ({overall.currency})</option>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
        <label>Time period
          <select value={scope} onChange={(event) => update({
            scope: event.target.value, selectedPeriod: null, selectedPrior: null,
          })}>
            <option value="overall">Match Overall</option>
            <option value="all">All recorded history</option>
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </label>
        {periods.length > 0 && <label>Period
          <select value={period} onChange={(event) => update({ selectedPeriod: event.target.value })}>
            {periods.map((value) => <option key={value} value={value}>{periodLabel(value, grain)}</option>)}
          </select>
        </label>}
        {earlier.length > 0 && <label>Compare with
          <select value={prior} onChange={(event) => update({ selectedPrior: event.target.value })}>
            {earlier.map((value) => <option key={value} value={value}>{periodLabel(value, grain)}</option>)}
          </select>
        </label>}
        <label>Sort by
          <select value={effectiveSort} onChange={(event) => update({ sort: event.target.value })}>
            <option value="name">Dealer name</option><option value="orders">Most orders</option>
            <option value="profit">Highest gross profit</option>
            <option value="change" disabled={!prior}>Largest change</option>
          </select>
        </label>
      </div>
      {!data ? <p role={error ? "alert" : "status"}>{error ?? "Loading contributions…"}</p> : sorted.length ? (
        <div className="table-scroll"><table>
          <thead><tr><th>Dealer</th><th>Orders</th>
            <th>{scope === "all" ? "Gross profit · all history" : periodLabel(period, grain)}</th>
            {prior && <><th>{periodLabel(prior, grain)}</th><th>Change</th></>}
          </tr></thead>
          <tbody>{sorted.map((row) => (
            <tr key={row.id}><th scope="row"><button className="table-link" type="button"
              aria-current={row.id === dealerId ? "true" : undefined} onClick={() => onInspectDealer(row.id)}>{row.name}</button></th>
              <td>{row.orders}</td><td>{money(row.current)}</td>
              {prior && <><td>{money(row.prior)}</td><td>{money(row.change)}</td></>}
            </tr>
          ))}</tbody>
          <tfoot><tr><th scope="row">All dealers</th><td>{totals.orders}</td><td>{money(totals.current)}</td>
            {prior && <><td>{money(totals.prior)}</td><td>{money(totals.current - totals.prior)}</td></>}
          </tr></tfoot>
        </table></div>
      ) : <p>No recorded orders in this currency for the selected period.</p>}
    </section>
  );
}

function OverallTrends({ useApi, dealerId, onInspectDealer }) {
  const [grain, setGrain] = useState("month");
  const [choice, setChoice] = useState({});
  const [comparison, setComparison] = useState("year");
  const [comparisonPeriod, setComparisonPeriod] = useState(null);
  const [contributionFilters, setContributionFilters] = useState({});
  const { data, error } = useApi("/api/dealer-period-trends?grain=" + grain);
  const sizeControl = (
    <label>Period size
      <select value={grain} onChange={(event) => {
        setGrain(event.target.value);
        setChoice({ currency: choice.currency });
        setComparisonPeriod(null);
      }}>
        <option value="month">Monthly</option>
        <option value="year">Yearly</option>
      </select>
    </label>
  );
  if (error || !data) return <>{sizeControl}<p role={error ? "alert" : "status"}>{error ?? "Loading trends…"}</p></>;
  if (!data.rows.length) return <p>No order history available.</p>;

  const label = (period) => periodLabel(period, grain);
  const currencies = [...new Set(data.rows.map((row) => row.currency))].sort();
  const currency = currencies.includes(choice.currency) ? choice.currency : (currencies.includes("EUR") ? "EUR" : currencies[0]);
  const first = periodStart(data.coverage.first_order, grain);
  const last = periodStart(data.coverage.last_order, grain);
  const periods = [];
  for (let mark = first; mark <= last; mark = shiftPeriod(mark, grain, periodMonths[grain])) periods.push(mark);
  const previous = (period) => shiftPeriod(period, grain, -periodMonths[grain]);
  const lastYear = (period) => shiftPeriod(period, grain, -12);
  const newestFirst = [...periods].reverse();
  const period = periods.includes(choice.period) ? choice.period
    : newestFirst.find((value) => value < last && lastYear(value) > first)
      ?? newestFirst.find((value) => value < last) ?? last;
  const comparisonChoices = newestFirst.filter((value) => value < period);
  const prior = comparison === "custom" && comparisonChoices.includes(comparisonPeriod) ? comparisonPeriod
    : comparison === "year" ? lastYear(period) : previous(period);
  const comparable = prior >= first;
  const { contributions, totals } = contributionTotals(data.rows, currency, period, comparable ? prior : null);
  const money = (units) => formatMoney(units, currency);
  const grossResult = (units) => money(Math.abs(units)) + (units < 0 ? " gross loss" : " gross profit");
  const profitChange = totals.current - totals.prior;

  return (
    <>
      <section className="panel trend-overview">
        <h2>Overall trends</h2>
      <div className="queue-filters trend-controls">
        {sizeControl}
        <label>Currency
          <select value={currency} onChange={(event) => setChoice({ ...choice, currency: event.target.value })}>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
        <label>Period
          <select value={period} onChange={(event) => setChoice({ ...choice, period: event.target.value })}>
            {newestFirst.map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </select>
        </label>
        <label>Compare with
          <select value={comparison} onChange={(event) => setComparison(event.target.value)}>
            <option value="year">Same period last year</option>
            {grain !== "year" && <option value="previous">Previous {grain}</option>}
            {grain === "year" && comparison === "previous" && <option value="previous">Previous year</option>}
            <option value="custom">Choose an earlier period</option>
          </select>
        </label>
        {comparison === "custom" && comparisonChoices.length > 0 && (
          <label>Comparison period
            <select value={prior} onChange={(event) => setComparisonPeriod(event.target.value)}>
              {comparisonChoices.map((value) => <option value={value} key={value}>{label(value)}</option>)}
            </select>
          </label>
        )}
      </div>
      {(period === last || period === first || prior === first) && (
        <p role="status">A period at the edge of this snapshot may be incomplete ({data.coverage.first_order} to {data.coverage.last_order}).</p>
      )}
        <dl className="profile-facts trend-scope">
          <div><dt>{label(period)}</dt><dd>{grossResult(totals.current)} · {totals.orders} orders</dd></div>
          {comparable ? <>
            <div><dt>{label(prior)}</dt><dd>{grossResult(totals.prior)} · {totals.priorOrders} orders</dd></div>
            <div><dt>Difference vs. comparison period</dt><dd>{money(profitChange)}</dd></div>
          </> : <div><dt>Comparison</dt><dd>No prior period in the snapshot</dd></div>}
        </dl>
        <div className="details">
          <ContributionPie title="Positive dealer profit" rows={contributions} money={money} />
          <ContributionPie title="Dealer losses" rows={contributions} negative money={money} />
        </div>
      </section>
      <DealerContributions useApi={useApi} overall={{ data, grain, currency, period, prior: comparable ? prior : null }}
        currencies={currencies} dealerId={dealerId} onInspectDealer={onInspectDealer}
        filters={contributionFilters} setFilters={setContributionFilters} />
    </>
  );
}

export default function DealerPeriodTrends({ useApi, initialDealerId }) {
  const [dealerId, setDealerId] = useState(initialDealerId);
  const historySection = useRef(null);
  const { data: library, error: libraryError } = useApi("/api/dealer-library");
  const dealers = library?.map((row) => ({ DealerID: row.id, Dealer: row.name })) ?? [];
  function openHistory(id) {
    if (id) setDealerId(id);
    historySection.current?.scrollIntoView({ block: "start" });
    historySection.current?.focus({ preventScroll: true });
  }
  return (
    <div className="review-flow">
      <button type="button" className="table-link trend-history-jump" onClick={() => openHistory(null)}>Go to dealer history</button>
      <OverallTrends useApi={useApi} dealerId={dealerId} onInspectDealer={openHistory} />
      <section className="panel review-flow" aria-label="Per-dealer trends" tabIndex={-1} ref={historySection}>
        <h2>Dealer history</h2>
        {libraryError && <p role="alert">{libraryError}</p>}
        {library && <DealerPicker dealers={dealers} dealerID={dealerId} onSelectDealer={setDealerId} />}
        {dealerId ? <DealerHistory key={dealerId} useApi={useApi} dealerId={dealerId} />
          : <p>Choose a dealer to see its recorded orders by year and gross profit in its own currency.</p>}
      </section>
    </div>
  );
}
