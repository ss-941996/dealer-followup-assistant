import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import DealerQueue from "./DealerQueue.jsx";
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
      (data) => setResult({ path, data }),
      (error) => {
        if (!controller.signal.aborted) setResult({ path, error: error.message });
      },
    );
    return () => controller.abort();
  }, [path]);
  return result?.path === path ? result : {};
}

function App() {
  return (
    <main>
      <header>
        <p className="source">AdventureWorksDW2022 · Reseller sales</p>
        <h1>Dealer Follow-up</h1>
      </header>
      <DealerQueue useApi={useApi} />
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
