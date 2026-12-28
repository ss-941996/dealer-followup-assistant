import React, { useState } from "react";

function monthLabel(month) {
  return new Intl.DateTimeFormat("en", {
    month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(month + "-01T00:00:00Z"));
}

function Commentary({ currency, month }) {
  const [text, setText] = useState("");
  const [questions, setQuestions] = useState([]);
  const [approved, setApproved] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [draftSource, setDraftSource] = useState("");

  async function generate() {
    setGenerating(true);
    setError("");
    setCopyStatus("");
    try {
      const query = new URLSearchParams({ currency, month });
      const response = await fetch("/api/monthly-profit/draft?" + query, { method: "POST" });
      const draft = await response.json().catch(() => null);
      if (!response.ok || !draft) {
        throw new Error(typeof draft?.detail === "string" ? draft.detail : "Could not generate a draft.");
      }
      setText(draft.summary);
      setQuestions(draft.open_questions);
      setDraftSource(draft.source);
      setApproved(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setGenerating(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopyStatus("Approved commentary copied.");
    } catch {
      setCopyStatus("Clipboard unavailable. Select and copy the approved text manually.");
    }
  }

  return (
    <section className="panel review-controls" aria-labelledby="profit-commentary">
      <h2 id="profit-commentary">Monthly commentary</h2>
      <button type="button" disabled={generating} onClick={generate}>
        {generating ? "Generating draft…" : "Generate draft"}
      </button>
      {error && <p role="alert">{error} You can still write your commentary below.</p>}
      {draftSource && (
        <p role="status">{draftSource === "ai" ? "AI draft loaded." : "Draft prepared from the calculated figures."}</p>
      )}
      <label>Commentary
        <textarea rows={6} value={text} readOnly={generating}
          placeholder="Write a summary or generate a draft from the figures."
          onChange={(event) => {
            setText(event.target.value);
            setApproved(false);
            setCopyStatus("");
          }} />
      </label>
      {questions.length > 0 && (
        <ul aria-label="Questions to verify">
          {questions.map((question, index) => <li key={index}>{question}</li>)}
        </ul>
      )}
      <label className="commentary-approval">
        <input type="checkbox" checked={approved} disabled={generating || !text.trim()}
          onChange={(event) => { setApproved(event.target.checked); setCopyStatus(""); }} />
        I checked the figures and approve this commentary
      </label>
      <button type="button" disabled={generating || !approved || !text.trim()} onClick={copy}>
        Copy approved commentary
      </button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </section>
  );
}

function ProfitReport({ useApi, currency, month }) {
  const query = new URLSearchParams({ currency, month });
  const { data, error } = useApi("/api/monthly-profit?" + query);
  const [dealerId, setDealerId] = useState(null);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading gross profit…</p>;

  const amount = new Intl.NumberFormat("en", {
    style: "currency", currency, currencyDisplay: "code",
    minimumFractionDigits: 4, maximumFractionDigits: 4,
  });
  const money = (units) => amount.format(units / 10000);
  const selected = data.dealers.find((dealer) => dealer.id === dealerId);
  const currentLabel = monthLabel(data.month);
  const priorLabel = monthLabel(data.prior_month);

  return (
    <>
      <div className="metrics">
        <div className="metric"><span>{currentLabel} gross profit</span><strong>{money(data.totals.current)}</strong></div>
        <div className="metric"><span>{priorLabel} gross profit</span><strong>{money(data.totals.prior)}</strong></div>
        <div className="metric"><span>Change from prior year</span><strong>{money(data.totals.change)}</strong></div>
      </div>
      <p className="coverage">All territories · AdventureWorks demo data · Amounts shown to four decimal places</p>
      <div className="details monthly-details">
        <section className="panel" aria-labelledby="dealer-contributions">
          <h2 id="dealer-contributions">Dealer contributions</h2>
          <p>Largest movements first. Select a dealer to see its orders in both months.</p>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Dealer</th><th>{currentLabel}</th><th>{priorLabel}</th><th>Change</th></tr></thead>
              <tbody>{data.dealers.map((dealer) => (
                <tr key={dealer.id}>
                  <th scope="row"><button type="button" className="table-link"
                    aria-current={dealer.id === dealerId ? "true" : undefined}
                    onClick={() => setDealerId(dealer.id)}>{dealer.name}</button></th>
                  <td>{money(dealer.current)}</td><td>{money(dealer.prior)}</td><td>{money(dealer.change)}</td>
                </tr>
              ))}</tbody>
              <tfoot><tr><th scope="row">All dealers</th><td>{money(data.totals.current)}</td>
                <td>{money(data.totals.prior)}</td><td>{money(data.totals.change)}</td></tr></tfoot>
            </table>
          </div>
          {selected && (
            <section className="monthly-orders" aria-live="polite">
              <h3>{selected.name} orders</h3>
              <div className="table-scroll order-history-table">
                <table>
                  <thead><tr><th>Order</th><th>Date</th><th>Territory</th><th>Gross profit</th></tr></thead>
                  <tbody>{selected.orders.map((order) => (
                    <tr key={JSON.stringify([order.order_number, order.order_date, order.territory])}>
                      <th scope="row">{order.order_number}</th><td>{order.order_date}</td>
                      <td>{order.territory}</td><td>{money(order.profit_units)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </section>
          )}
        </section>
        <Commentary currency={currency} month={month} />
      </div>
    </>
  );
}

export default function MonthlyProfitReview({ useApi }) {
  const { data, error } = useApi("/api/monthly-profit/periods");
  const [selection, setSelection] = useState(null);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading reporting months…</p>;
  const currencies = Object.keys(data.currencies);
  if (!currencies.length) return <p>No months with recorded orders in both comparison periods.</p>;
  const currency = selection?.currency ?? (currencies.includes("EUR") ? "EUR" : currencies[0]);
  const months = data.currencies[currency];
  const month = selection?.month ?? months[0];

  return (
    <>
      <div className="queue-filters">
        <label>Currency
          <select value={currency} onChange={(event) => setSelection({ currency: event.target.value })}>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
        <label>Reporting month
          <select value={month} onChange={(event) => setSelection({ currency, month: event.target.value })}>
            {months.map((option) => <option key={option} value={option}>{monthLabel(option)}</option>)}
          </select>
        </label>
      </div>
      <ProfitReport key={currency + "/" + month} useApi={useApi} currency={currency} month={month} />
    </>
  );
}
