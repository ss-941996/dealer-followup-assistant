import React, { useState } from "react";

export default function DealerReview({ dealerID, snapshot, useApi }) {
  const { data, error } = useApi(`/api/dealers/${dealerID}/evidence`);
  const storageKey = `dealer-follow-up:${snapshot}:${dealerID}`;
  const [outcome, setOutcome] = useState(() => localStorage.getItem(storageKey) ?? "");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [saved, setSaved] = useState(false);

  async function generateDraft() {
    setGenerating(true);
    setDraftError("");
    try {
      const response = await fetch(`/api/dealers/${dealerID}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verified_notes: notes }),
      });
      if (!response.ok) {
        const detail = (await response.json().catch(() => null))?.detail;
        throw new Error(typeof detail === "string" ? detail : "Could not generate a draft.");
      }
      setDraft(await response.json());
    } catch (requestError) {
      setDraftError(requestError.message);
    } finally {
      setGenerating(false);
    }
  }

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dealer evidence…</p>;

  return (
    <div className="details dealer-review">
      <div>
        <h3>Order activity through {data.as_of_date}</h3>
        {data.currency_territory_activity.length === 0 ? <p>No orders found.</p> : (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Currency</th><th>Territory</th><th>Orders</th><th>Latest order</th></tr></thead>
              <tbody>{data.currency_territory_activity.map((row) => (
                <tr key={JSON.stringify([row.CurrencyCode, row.Territory])}>
                  <th scope="row">{row.CurrencyCode ?? "Unknown"}</th>
                  <td>{row.Territory ?? "Unknown"}</td><td>{row.OrderCount}</td><td>{row.LastOrderDate}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {data.account_match_checked && (
          <>
            <h3>Possible account changes</h3>
            {data.possible_account_matches.length === 0 ? <p>No matching contact details found.</p> : (
              <ul>{data.possible_account_matches.map((match) => (
                <li key={match.DealerID}>
                  {match.Dealer} ({match.DealerCode}) · shared {[
                    match.PhoneMatch && "phone", match.AddressMatch && "address",
                  ].filter(Boolean).join(" and ")} · last order {match.LastOrderDate ?? "unknown"}
                </li>
              ))}</ul>
            )}
          </>
        )}
      </div>
      <div className="review-controls">
        <h3>AI follow-up draft</h3>
        <label>Verified reviewer notes
          <textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <button type="button" disabled={generating} onClick={generateDraft}>
          {generating ? "Generating draft…" : "Generate draft"}
        </button>
        {draftError && <p role="alert">{draftError}</p>}
        {draft && (
          <>
            <label>Draft summary
              <textarea rows={5} value={draft.summary}
                onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
            </label>
            {draft.open_questions.length > 0 && (
              <ul aria-label="Questions to verify">
                {draft.open_questions.map((question, index) => <li key={index}>{question}</li>)}
              </ul>
            )}
          </>
        )}
        <label>Review outcome
          <select value={outcome} onChange={(event) => { setOutcome(event.target.value); setSaved(false); }}>
            <option value="">Select an outcome</option>
            <option>Still ordering</option>
            <option>Account change confirmed</option>
            <option>Follow-up needed</option>
            <option>Insufficient evidence</option>
          </select>
        </label>
        <button type="button" disabled={!outcome} onClick={() => {
          localStorage.setItem(storageKey, outcome);
          setSaved(true);
        }}>Save outcome locally</button>
        {saved && <p role="status">Outcome saved in this browser.</p>}
      </div>
    </div>
  );
}
