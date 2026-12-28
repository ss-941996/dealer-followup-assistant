import React, { useState } from "react";
import DealerOrders from "./DealerOrders.jsx";

function DealerProfile({ useApi, dealer }) {
  const { data, error } = useApi("/api/dealer-library/" + dealer.id);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealer profile…</p>;
  return (
    <div className="dealer-profile">
      <dl className="profile-facts">
        <div><dt>Dealer ID</dt><dd>{dealer.id}</dd></div>
        <div><dt>Account code</dt><dd>{dealer.code || "—"}</dd></div>
        <div><dt>Last order</dt><dd>{dealer.last_order || "—"}</dd></div>
        <div><dt>Recorded currencies</dt><dd>{dealer.currencies.join(", ") || "—"}</dd></div>
      </dl>
      <div className="dealer-actions">
        <a href={"#review/" + dealer.id}>Review dealer</a>
        <a href={"#trends/" + dealer.id}>View trends</a>
      </div>
      <h3>Order history</h3>
      <DealerOrders orders={data.orders} />
      <h3>Possible account matches</h3>
      {data.matches.length ? <ul>
        {data.matches.map((match) => (
          <li key={match.id}>{match.name} · {match.code || match.id} · Shared {[
            match.phone_match && "phone", match.address_match && "address",
          ].filter(Boolean).join(" and ")}</li>
        ))}
      </ul> : <p>No shared contact flags in the snapshot.</p>}
    </div>
  );
}

export default function DealerLibrary({ useApi }) {
  const { data, error } = useApi("/api/dealer-library");
  const [query, setQuery] = useState("");
  const [currency, setCurrency] = useState("");
  const [letter, setLetter] = useState(null);
  const [openDealer, setOpenDealer] = useState(null);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealers…</p>;

  const search = query.trim().toLowerCase();
  const currencies = [...new Set(data.flatMap((dealer) => dealer.currencies))].sort();
  const groups = new Map();
  for (const dealer of data) {
    if (currency && !dealer.currencies.includes(currency)) continue;
    if (search && ![dealer.name, dealer.id, dealer.code].some(
      (field) => String(field ?? "").toLowerCase().includes(search)
    )) continue;
    const first = dealer.name.trim().charAt(0).toUpperCase();
    const group = /^[A-Z]$/.test(first) ? first : "#";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(dealer);
  }
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", ...(groups.has("#") ? ["#"] : [])];
  const active = groups.has(letter) ? letter : null;
  function dealerList(value) {
    return (
      <ul className="library-list">
        {groups.get(value).map((dealer) => (
          <li key={dealer.id}>
            <button type="button" className="library-row" aria-expanded={openDealer === dealer.id}
              onClick={() => setOpenDealer(openDealer === dealer.id ? null : dealer.id)}>
              <strong>{dealer.name}</strong>
              <span>{dealer.order_count} {dealer.order_count === 1 ? "order" : "orders"}</span>
            </button>
            {openDealer === dealer.id && <DealerProfile useApi={useApi} dealer={dealer} />}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section>
      <div className="queue-filters">
        <label>Search by dealer name, ID, or code
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label>Recorded currency
          <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
            <option value="">All currencies</option>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
      </div>
      {!groups.size && <p role="status">No dealers match your filters.</p>}
      {search ? letters.filter((value) => groups.has(value)).map((value) => (
        <section key={value} className="library-group" aria-labelledby={"dealers-" + value}>
          <h2 id={"dealers-" + value}>{value} <span>· {groups.get(value).length} dealers</span></h2>
          {dealerList(value)}
        </section>
      )) : (
        <ul className="library-alphabet" aria-label="Browse dealers by first letter">
          {letters.map((value) => (
            <li key={value}>
              <button type="button" aria-expanded={value === active} disabled={!groups.has(value)}
                onClick={() => setLetter(value === active ? null : value)}>
                <strong>{value}</strong><span>{groups.get(value)?.length ?? 0} dealers</span>
              </button>
              {value === active && dealerList(value)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
