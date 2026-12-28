import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import DealerLibrary from "./DealerLibrary.jsx";
import DealerPeriodTrends from "./DealerPeriodTrends.jsx";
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

const views = [
  { route: "trends", title: "Dealer Trends" },
  { route: "review", title: "Gross Profit Review" },
  { route: "library", title: "Dealer Library" },
];

function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    function onNavigate() {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);
  const [route, dealer] = hash.slice(1).split("/");
  const active = views.find((view) => view.route === route) ?? views[0];
  const dealerId = /^[1-9]\d*$/.test(dealer ?? "") ? Number(dealer) : null;
  return (
    <div className="app-shell">
      <header className="app-masthead">Dealer Profit Review</header>
      <aside className="app-sidebar">
        <div className="sidebar-content">
          <nav aria-label="Platform navigation">
            {views.map((view) => <a key={view.route} href={"#" + view.route}
              aria-current={active === view ? "page" : undefined}>{view.title}</a>)}
          </nav>
        </div>
      </aside>
      <main>
        <header className="view-header">
          <h1>{active.title}</h1>
        </header>
        {active.route === "trends" && <DealerPeriodTrends key={hash} useApi={useApi} initialDealerId={dealerId} />}
        {active.route === "review" && <MonthlyProfitReview key={hash} useApi={useApi} initialDealerId={dealerId} />}
        {active.route === "library" && <DealerLibrary useApi={useApi} />}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
