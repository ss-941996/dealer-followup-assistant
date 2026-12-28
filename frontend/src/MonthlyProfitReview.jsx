import React, { useState } from "react";
import DealerOrders from "./DealerOrders.jsx";
import DealerPicker from "./DealerPicker.jsx";

function monthLabel(month) {
  return new Intl.DateTimeFormat("en", {
    month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(month + "-01T00:00:00Z"));
}

function Commentary({ currency, period, dealer }) {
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
      const query = new URLSearchParams({ currency, period });
      const response = await fetch("/api/dealer-review/" + dealer.id + "/draft?" + query, { method: "POST" });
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
    <>
    <section className="panel review-controls" aria-labelledby="profit-draft">
      <h2 id="profit-draft">3. Draft commentary</h2>
      <p>{dealer.name} · {currency} · {periodLabel(period)}</p>
      <button type="button" disabled={generating} onClick={generate}>
        {generating ? "Generating draft…" : "Generate draft"}
      </button>
      {error && <p role="alert">{error} You can still write your commentary below.</p>}
      {draftSource && (
        <p role="status">{draftSource === "ai" ? "AI draft loaded." : "Draft prepared from the calculated figures."}</p>
      )}
      {questions.length > 0 && (
        <ul aria-label="Questions to verify">
          {questions.map((question, index) => <li key={index}>{question}</li>)}
        </ul>
      )}
    </section>
    <section className="panel review-controls" aria-labelledby="profit-commentary">
      <h2 id="profit-commentary">4. Review and copy</h2>
      <label>Commentary
        <textarea rows={6} value={text} readOnly={generating}
          placeholder="Write a summary or generate a draft from the figures."
          onChange={(event) => {
            setText(event.target.value);
            setApproved(false);
            setCopyStatus("");
          }} />
      </label>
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
    </>
  );
}

function periodLabel(period) {
  if (period === "all") return "All recorded history";
  if (period.includes("-Q")) return period.replace("-Q", " Q");
  return period.length === 4 ? period : monthLabel(period);
}

function ReviewFigures({ useApi, dealer, currency, period }) {
  const query = new URLSearchParams({ currency, period });
  const { data, error } = useApi("/api/dealer-review/" + dealer.id + "?" + query);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading gross profit and orders…</p>;

  const money = (units) => (units < 0 ? "-" : "") + currency + " " +
    new Intl.NumberFormat("en", { minimumFractionDigits: 4, maximumFractionDigits: 4 })
      .format(Math.abs(units) / 10000);

  return (
    <>
      <section className="panel" aria-labelledby="profit-reconcile">
        <h2 id="profit-reconcile">2. Review gross profit and orders</h2>
        <p>{data.start} to {data.end} · {currency}{data.partial && " · Partial period in this snapshot"}</p>
        <dl className="profile-facts">
          <div><dt>Gross profit</dt><dd>{money(data.current.profit)}</dd></div>
          <div><dt>Recorded orders</dt><dd>{data.current.order_count}</dd></div>
          {data.prior && <>
            <div><dt>{periodLabel(data.prior.period)} gross profit</dt><dd>{money(data.prior.profit)}</dd></div>
            <div><dt>Change from prior year</dt><dd>{money(data.current.profit - data.prior.profit)}</dd></div>
          </>}
        </dl>
        {period !== "all" && !data.prior && <p className="coverage">A full prior-year comparison is unavailable for this selection.</p>}
        <h3>{period === "all" ? "All recorded orders" : "Orders in " + periodLabel(period)}</h3>
        {period === "all" && dealer.currencies.length > 1 && (
          <p>All currencies are listed below. Gross profit above totals only {currency}.</p>
        )}
        <DealerOrders orders={data.orders} />
      </section>
      <Commentary key={currency + "/" + period} currency={currency} period={period} dealer={dealer} />
    </>
  );
}

function SelectedDealerReview({ useApi, dealerId }) {
  const { data, error } = useApi("/api/dealer-library/" + dealerId);
  const [currencyChoice, setCurrencyChoice] = useState(null);
  const [period, setPeriod] = useState("all");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealer profile…</p>;

  const currencies = [...new Set(data.orders.map((order) => order.currency))].sort();
  const currency = currencyChoice ?? (currencies.includes("EUR") ? "EUR" : currencies[0]);
  const dealer = { ...data, currencies };
  const months = [...new Set(data.orders.filter((order) => order.currency === currency)
    .map((order) => order.order_date.slice(0, 7)))];
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  const quarters = [...new Set(months.map((month) => month.slice(0, 4) + "-Q" + Math.ceil(Number(month.slice(5)) / 3)))];

  return (
    <>
      <section className="review-account" aria-label="Selected dealer">
        <h2>{data.name}</h2>
        <p>Dealer {data.id}{data.code && " · " + data.code}</p>
        <div className="dealer-actions"><a href="#review">Choose another dealer</a><a href={"#trends/" + data.id}>View trends</a></div>
      </section>
      {currency ? <>
        <section>
          <h2>1. Pick a reporting period</h2>
          <div className="queue-filters">
            <label>Currency
              <select value={currency} onChange={(event) => {
                setCurrencyChoice(event.target.value);
                setPeriod("all");
              }}>
                {currencies.map((code) => <option key={code}>{code}</option>)}
              </select>
            </label>
            <label>Reporting period
              <select value={period} onChange={(event) => setPeriod(event.target.value)}>
                <option value="all">All recorded history</option>
                {[["Years", years], ["Quarters", quarters], ["Months", months]].map(([label, periods]) => (
                  <optgroup key={label} label={label}>
                    {periods.map((value) => <option key={value} value={value}>{periodLabel(value)}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
        </section>
        <ReviewFigures key={currency + "/" + period} useApi={useApi} dealer={dealer} currency={currency} period={period} />
      </> : <p>No recorded orders for this dealer in the snapshot.</p>}
    </>
  );
}

function ChooseDealer({ useApi, onSelectDealer }) {
  const { data, error } = useApi("/api/dealer-library");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealers…</p>;
  return <DealerPicker dealers={data.map((dealer) => ({ DealerID: dealer.id, Dealer: dealer.name }))}
    dealerID={null} onSelectDealer={onSelectDealer} />;
}

export default function MonthlyProfitReview({ useApi, initialDealerId }) {
  return (
    <div className="review-flow">
      {initialDealerId ? <SelectedDealerReview key={initialDealerId} useApi={useApi} dealerId={initialDealerId} />
        : <ChooseDealer useApi={useApi} onSelectDealer={(id) => { window.location.hash = "review/" + id; }} />}
    </div>
  );
}