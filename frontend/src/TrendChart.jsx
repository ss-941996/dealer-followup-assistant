import React, { useEffect, useRef, useState } from "react";

const plot = { left: 62, right: 20, top: 16, bottom: 34, height: 224 };
const alertColor = "#ab3d2c";
const months = new Intl.DateTimeFormat("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthLabel = (date) => months.format(new Date(date + "T00:00:00Z"));

export default function TrendChart({ points, series, unit, markAlerts = false, monthly = false,
  periodLabel, formatValue, formatAxis }) {
  const canvas = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(null);
  const index = Math.min(points.length - 1, active ?? points.length - 1);
  const selected = points[index];
  const labelForPoint = periodLabel ?? (monthly ? monthLabel : (date) => date);

  useEffect(() => {
    const element = canvas.current;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (width <= plot.left + plot.right) return;
    const element = canvas.current;
    const scale = window.devicePixelRatio || 1;
    element.width = Math.round(width * scale);
    element.height = Math.round(plot.height * scale);
    const context = element.getContext("2d");
    context.scale(scale, scale);
    context.font = "11px system-ui";
    const bottom = plot.height - plot.bottom;
    const plotWidth = width - plot.left - plot.right;
    const x = (n) => plot.left + (points.length === 1 ? plotWidth / 2 : n * plotWidth / (points.length - 1));
    const values = points.flatMap((point) => series.map(({ key }) => point[key] ?? 0));
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    const step = Math.max(1, Math.ceil((high - low) / 4));
    const minimum = Math.floor(low / step) * step;
    const maximum = Math.max(step, Math.ceil(high / step) * step);
    const y = (value) => bottom - (value - minimum) * (bottom - plot.top) / (maximum - minimum);

    for (let tick = minimum; tick <= maximum; tick += step) {
      const height = y(tick);
      context.strokeStyle = tick === 0 ? "#91aaa2" : "#dbe6e1";
      context.beginPath();
      context.moveTo(plot.left, height);
      context.lineTo(width - plot.right, height);
      context.stroke();
      context.fillStyle = "#4b6262";
      context.textAlign = "right";
      context.fillText(formatAxis ? formatAxis(tick) : String(tick), plot.left - 9, height + 4);
    }

    const tickCount = Math.min(points.length, Math.max(2, Math.floor(width / 105)));
    for (let tick = 0; tick < tickCount; tick++) {
      const pointIndex = Math.round(tick * (points.length - 1) / Math.max(1, tickCount - 1));
      context.textAlign = tick === 0 ? "left" : tick === tickCount - 1 ? "right" : "center";
      context.fillText(periodLabel ? periodLabel(points[pointIndex].date) : monthLabel(points[pointIndex].date),
        x(pointIndex), bottom + 21);
    }

    for (const { key, color, dashed } of series) {
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = 2;
      context.setLineDash(dashed ? [5, 4] : []);
      context.beginPath();
      let linked = false;
      points.forEach((point, pointIndex) => {
        const value = point[key];
        if (value == null) {
          linked = false;
          return;
        }
        if (linked) context.lineTo(x(pointIndex), y(value));
        else context.moveTo(x(pointIndex), y(value));
        linked = true;
      });
      context.stroke();
      if (points.length <= 48) {
        points.forEach((point, pointIndex) => {
          if (point[key] == null) return;
          context.beginPath();
          context.arc(x(pointIndex), y(point[key]), 2.5, 0, 2 * Math.PI);
          context.fill();
        });
      }
    }
    context.setLineDash([]);

    if (markAlerts) {
      context.fillStyle = alertColor;
      points.forEach((point, pointIndex) => {
        if (!point.became_overdue) return;
        context.beginPath();
        context.arc(x(pointIndex), y(point.days_since_order), 4, 0, 2 * Math.PI);
        context.fill();
      });
    }

    context.strokeStyle = "#748987";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x(index), plot.top);
    context.lineTo(x(index), bottom);
    context.stroke();
  }, [width, points, series, index, markAlerts, periodLabel, formatAxis]);

  return (
    <figure className="trend-chart">
      <ul className="chart-legend">
        {series.map((item) => (
          <li key={item.key}><span style={{ color: item.color }} data-dashed={item.dashed} />{item.label}</li>
        ))}
        {markAlerts && <li><span className="alert-dot" style={{ color: alertColor }} />New follow-up alert</li>}
      </ul>
      <canvas ref={canvas} aria-hidden="true" onPointerMove={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const fraction = (event.clientX - bounds.left - plot.left) / (bounds.width - plot.left - plot.right);
        setActive(Math.round(Math.min(1, Math.max(0, fraction)) * (points.length - 1)));
      }} />
      <figcaption className="chart-reading">
        <label>
          {periodLabel ? "Inspect period" : monthly ? "Inspect month" : "Inspect date"}
          <input type="range" min="0" max={points.length - 1} value={index}
            aria-valuetext={labelForPoint(selected.date)}
            onChange={(event) => setActive(Number(event.target.value))} />
        </label>
        <p><strong>{labelForPoint(selected.date)}</strong>{" · "}
          {series.map(({ key, label }) => selected[key] == null
            ? `${label}: unavailable`
            : `${label}: ${formatValue ? formatValue(selected[key]) : `${selected[key]} ${unit}`}`).join(" · ")}
          {markAlerts && selected.became_overdue && " · New follow-up alert"}
        </p>
      </figcaption>
    </figure>
  );
}
