"""Dealer Follow-up API and bundled dashboard."""

from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.dealer_data import dealer_activity_example, dealer_evidence, dealer_queue
from backend.dealer_analytics import dealer_library, dealer_period_trends, dealer_profile
from backend.dealer_draft import generate_dealer_draft
from backend.dealer_profit import dealer_profit
from backend.dealer_review import dealer_profit_review, dealer_profit_review_draft
from backend.dealer_trends import dealer_trends
from backend.monthly_profit import monthly_profit, monthly_profit_draft, monthly_profit_periods

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
app = FastAPI(title="Monthly Gross Profit Review")

app.get("/api/monthly-profit/periods")(monthly_profit_periods)
app.get("/api/monthly-profit")(monthly_profit)
app.post("/api/monthly-profit/draft")(monthly_profit_draft)
app.get("/api/dealer-library")(dealer_library)
app.get("/api/dealer-library/{dealer_id}")(dealer_profile)
app.get("/api/dealer-review/{dealer_id}")(dealer_profit_review)
app.post("/api/dealer-review/{dealer_id}/draft")(dealer_profit_review_draft)
app.get("/api/dealer-period-trends")(dealer_period_trends)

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
