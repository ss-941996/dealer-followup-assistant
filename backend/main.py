"""Dealer Follow-up API and bundled dashboard."""

from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.dealer_data import dealer_activity_example, dealer_evidence, dealer_queue
from backend.dealer_draft import generate_dealer_draft
from backend.dealer_profit import dealer_profit
from backend.dealer_trends import dealer_trends

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
app = FastAPI(title="Dealer Follow-up")

app.get("/api/dealer-queue")(dealer_queue)
app.get("/api/dealer-activity-example")(dealer_activity_example)
app.get("/api/dealers/{dealer_id}/evidence")(dealer_evidence)
app.get("/api/dealers/{dealer_id}/trends")(dealer_trends)
app.get("/api/dealer-profit")(dealer_profit)


class DraftRequest(BaseModel):
    verified_notes: str = Field(default="", max_length=2000)


@app.post("/api/dealers/{dealer_id}/draft")
def dealer_draft(dealer_id: int, request: DraftRequest):
    evidence = dealer_evidence(dealer_id)
    return generate_dealer_draft(evidence, request.verified_notes.strip())


# Mount after the API routes so the dashboard and API share the same origin.
frontend_dist = ROOT / "frontend" / "dist"
if (frontend_dist / "index.html").is_file():
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
