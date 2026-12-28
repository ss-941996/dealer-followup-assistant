import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import DealerQueue from "./DealerQueue.jsx";
import DealerTrends from "./DealerTrends.jsx";
import MonthlyProfitReview from "./MonthlyProfitReview.jsx";
import "./style.css";

async function get(path, signal) {
  const response = await fetch(path, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : "Could not reach the API.");
  }
  return response.json();
}

function useApi(path) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    get(path, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, data });
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ path, error: error.message });
      },
    );
    return () => controller.abort();
  }, [path]);
  return result?.path === path ? result : {};
}

function App() {
  const [view, setView] = useState("profit");
  const [dealerID, setDealerID] = useState(null);
  function showTrends(id) {
    setDealerID(id);
    setView("trends");
  }

  return (
    <main>
      <header>
        <p className="source">AdventureWorksDW2022 · Reseller sales</p>
        <h1>Monthly Gross Profit Review</h1>
      </header>
      <nav aria-label="Dashboard views">
        <button type="button" aria-pressed={view === "profit"} onClick={() => setView("profit")}>Monthly review</button>
        <button type="button" aria-pressed={view === "queue"} onClick={() => setView("queue")}>Follow-up queue</button>
        <button type="button" aria-pressed={view === "trends"} onClick={() => showTrends(dealerID ?? 686)}>Dealer trends</button>
      </nav>
      {view === "profit" && <MonthlyProfitReview useApi={useApi} />}
      {view === "queue" && <DealerQueue useApi={useApi} dealerID={dealerID} onSelectDealer={setDealerID} onViewTrends={showTrends} />}
      {view === "trends" && <DealerTrends useApi={useApi} dealerID={dealerID} onSelectDealer={setDealerID} />}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
