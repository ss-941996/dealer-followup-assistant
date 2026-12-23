"""Starter dashboard for the Dealer Profitability Review."""

import io

import pandas as pd
import streamlit as st


st.set_page_config(page_title="Dealer Profitability Review", page_icon="📊", layout="wide")

st.markdown("""<style>
.block-container {padding-top: 2rem; max-width: 1440px}
[data-testid="stMetric"] {background: #f5f7fa; border: 1px solid #e6eaf0; padding: 18px; border-radius: 12px}
</style>""", unsafe_allow_html=True)

st.title("Dealer Profitability Review")
st.caption("Finance review · Illustrative demo data · Commentary requires reviewer approval")

with st.sidebar:
    st.header("Review scope")
    territory = st.selectbox("Territory", ["North America"])
    quarter = st.selectbox("Quarter", ["FY2025 Q4", "FY2025 Q3", "FY2025 Q2", "FY2025 Q1"])
    threshold = st.slider("Flag margin drops above (pp)", 0.5, 10.0, 2.0, 0.5)
    st.divider()
    st.subheader("Data readiness")
    st.info("Illustrative figures loaded. Source validation is not yet connected.")

st.subheader("Sales beat plan. Why did gross profit fall?")
st.write(f"{territory} · {quarter} · Demo plan comparison")

plan_sales, actual_sales = 1_000_000, 1_050_000
plan_gp, actual_gp = 400_000, 367_500
plan_margin, actual_margin = plan_gp / plan_sales, actual_gp / actual_sales
sales_effect = (actual_sales - plan_sales) * plan_margin
margin_effect = actual_sales * (actual_margin - plan_margin)
gp_gap = actual_gp - plan_gp

metrics = st.columns(4)
metrics[0].metric("Actual sales", "$1.05m", "+$50k vs plan")
metrics[1].metric("Gross profit", "$367.5k", "-$32.5k vs plan", delta_color="inverse")
metrics[2].metric("Gross margin", "35.0%", "-5.0 pp vs plan", delta_color="inverse")
metrics[3].metric("GP gap", "-$32.5k", "Actual vs plan", delta_color="inverse")

bridge_col, context_col = st.columns([1.45, 1])
with bridge_col:
    st.subheader("Gross profit bridge")
    bridge = pd.DataFrame({"Driver": ["Plan gross profit", "Sales at plan margin", "Margin on actual sales", "Actual gross profit"], "Value ($k)": [400, sales_effect / 1000, margin_effect / 1000, actual_gp / 1000]})
    st.bar_chart(bridge.set_index("Driver"), color="#2476a8")
    st.caption(f"Reconciliation: ${sales_effect:,.0f} sales effect + ${margin_effect:,.0f} margin effect = ${gp_gap:,.0f} gross profit gap.")
with context_col:
    st.subheader("What the figures say")
    st.markdown(f"- Sales were **${actual_sales-plan_sales:,.0f} above plan** (**{(actual_sales/plan_sales-1):.1%}**).\n- At the planned 40% margin, extra sales would add **${sales_effect:,.0f}** gross profit.\n- The 5.0 pp lower margin reduced profit by **${abs(margin_effect):,.0f}** on actual sales.\n- Net gross profit finished **${abs(gp_gap):,.0f} below plan**.")
    st.warning(f"Margin movement exceeds the {threshold:.1f} pp review threshold. The cause is not established by these figures; follow up with Finance.")

st.subheader("Drill-down")
st.caption("Illustrative comparable movements. Dealer comparisons are prior-period proxies; no dealer-level plan is provided.")
dealer_tab, product_tab = st.tabs(["Dealers", "Product categories"])
dealers = pd.DataFrame([
    {"Dealer": "Metro Home Supply", "Sales ($k)": 286, "GP ($k)": 86, "GM": "30.1%", "GM change": "-6.2 pp", "Review flag": "Investigate"},
    {"Dealer": "Northstar Interiors", "Sales ($k)": 241, "GP ($k)": 91, "GM": "37.8%", "GM change": "-1.1 pp", "Review flag": "Within threshold"},
    {"Dealer": "Coastal Design Group", "Sales ($k)": 198, "GP ($k)": 65, "GM": "32.8%", "GM change": "-4.4 pp", "Review flag": "Investigate"},
])
products = pd.DataFrame([
    {"Product category": "Window treatments", "Sales ($k)": 620, "GP ($k)": 210, "GM": "33.9%", "GM change": "-5.8 pp", "Review flag": "Investigate"},
    {"Product category": "Hardware", "Sales ($k)": 250, "GP ($k)": 112, "GM": "44.8%", "GM change": "-0.8 pp", "Review flag": "Within threshold"},
    {"Product category": "Accessories", "Sales ($k)": 180, "GP ($k)": 45.5, "GM": "25.3%", "GM change": "-3.1 pp", "Review flag": "Investigate"},
])
with dealer_tab:
    st.dataframe(dealers, hide_index=True, use_container_width=True)
    selected_dealer = st.selectbox("Open dealer for review", dealers["Dealer"])
    st.write(f"Selected: **{selected_dealer}** · Validate the movement against source transactions and ask the account owner for context.")
with product_tab:
    st.dataframe(products, hide_index=True, use_container_width=True)
    selected_product = st.selectbox("Open category for review", products["Product category"])
    st.write(f"Selected: **{selected_product}** · Inspect product mix, cost and discount records before assigning a cause.")

st.subheader("Finance commentary")
draft = (f"For {territory}, {quarter}, sales were ${actual_sales:,.0f}, ${actual_sales-plan_sales:,.0f} above plan, while gross profit was ${actual_gp:,.0f}, ${abs(gp_gap):,.0f} below plan. Gross margin was {actual_margin:.1%}, down {(plan_margin-actual_margin)*100:.1f} percentage points. At plan margin, higher sales would have added ${sales_effect:,.0f} of gross profit; the margin effect on actual sales was -${abs(margin_effect):,.0f}. The figures identify a margin shortfall but do not establish its cause. Follow up on flagged dealer and product movements before attributing drivers.")
edited = st.text_area("Draft for reviewer edit", draft, height=180)
review_note = st.text_input("Verified reviewer context (optional)", placeholder="Add source-backed context; unverified assumptions should be labelled.")
approved = st.checkbox("I have reviewed and approve this commentary for export")
if approved:
    export = pd.DataFrame([{"Territory": territory, "Quarter": quarter, "Status": "Approved", "Commentary": edited, "Verified context": review_note}])
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        export.to_excel(writer, index=False, sheet_name="Approved commentary")
    st.download_button("Download approved commentary (.xlsx)", buffer.getvalue(), file_name="dealer_profitability_commentary.xlsx", mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
else:
    st.caption("Review and approve the edited draft to enable Excel export.")
