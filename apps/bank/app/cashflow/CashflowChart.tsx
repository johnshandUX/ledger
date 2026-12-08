"use client";

import { Button, formatCurrencyAmount } from "@johnshandux/ledger-design-system";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type CashflowMovement = Readonly<{
  id: string;
  date: string;
  label: string;
  amountMinor: number;
  direction: "inflow" | "outflow";
  classification: "actual" | "confirmed" | "estimated";
}>;

export type CashflowHistoricalPoint = Readonly<{
  date: string;
  closingBalanceMinor: number;
  movements?: readonly CashflowMovement[];
}>;

export type CashflowForecastPoint = Readonly<{
  date: string;
  openingBalanceMinor: number;
  closingBalanceMinor: number;
  lowerIllustrativeMinor: number;
  upperIllustrativeMinor: number;
  movements: readonly CashflowMovement[];
}>;

export type CashflowChartData = Readonly<{
  valuationDate: string;
  currency: "GBP";
  timezone: "Europe/London";
  eligibleAccountCount: number;
  forecastSummary: Readonly<{
    confirmedInflowsMinor: number;
    confirmedOutflowsMinor: number;
    estimatedInflowsMinor: number;
    estimatedOutflowsMinor: number;
    totalInflowsMinor: number;
    totalOutflowsMinor: number;
    netMovementMinor: number;
    movements: readonly CashflowMovement[];
  }>;
  historical: readonly CashflowHistoricalPoint[];
  forecast: readonly CashflowForecastPoint[];
}>;

export type CashflowSelectionRequest = Readonly<{ date: string; requestId: number }>;

type InspectablePoint = Readonly<{
  date: string;
  balanceMinor: number;
  classification: "Actual" | "Forecast";
  movements: readonly CashflowMovement[];
}>;

const DEFAULT_WIDTH = 960;

const exactCurrency = (minor: number) => formatCurrencyAmount(minor / 100, "GBP", "en-GB");

function compactCurrency(minor: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(minor / 100);
}

function formatDate(date: string, full = false) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: full ? "long" : "short",
    ...(full ? { year: "numeric" as const } : {}),
    timeZone: "Europe/London",
  }).format(new Date(`${date}T12:00:00Z`));
}

function pointsToPath(points: readonly { x: number; y: number }[]) {
  return points.map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

function niceStep(range: number, targetSteps: number) {
  const rough = range / Math.max(targetSteps, 1);
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const fraction = rough / power;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * power;
}

export function createNiceNumberTicks(values: readonly number[], targetCount = 5) {
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) return [];
  if (rawMin === rawMax) return [rawMin];
  const step = niceStep(rawMax - rawMin, targetCount - 1);
  const min = Math.floor(rawMin / step) * step;
  const max = Math.ceil(rawMax / step) * step;
  const ticks: number[] = [];
  for (let value = min; value <= max + step / 2; value += step) ticks.push(value);
  return ticks;
}

type EventMarker = Readonly<{ pointIndex: number; classification: "confirmed" | "estimated" }>;

export function selectForecastEventMarkers(points: readonly InspectablePoint[], historicalLength: number): EventMarker[] {
  const future = points.slice(historicalLength).map((point, offset) => ({
    pointIndex: historicalLength + offset,
    movements: point.movements,
    total: point.movements.reduce((sum, movement) => sum + Math.abs(movement.amountMinor), 0),
  })).filter(point => point.movements.length > 0);
  const confirmed = future.filter(point => point.movements.some(movement => movement.classification === "confirmed"));
  const estimated = future
    .filter(point => point.movements.every(movement => movement.classification === "estimated"))
    .sort((a, b) => b.total - a.total || a.pointIndex - b.pointIndex)
    .slice(0, 2);
  return [...confirmed.map(point => ({ pointIndex: point.pointIndex, classification: "confirmed" as const })),
    ...estimated.map(point => ({ pointIndex: point.pointIndex, classification: "estimated" as const }))]
    .sort((a, b) => a.pointIndex - b.pointIndex);
}

export function CashflowChart({ data, selectionRequest }: { data: CashflowChartData; selectionRequest?: CashflowSelectionRequest }) {
  const titleId = useId();
  const descriptionId = useId();
  const instructionsId = useId();
  const tableId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(DEFAULT_WIDTH);
  const [selectedIndex, setSelectedIndex] = useState(data.historical.length - 1);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => setChartWidth(Math.max(280, Math.round(viewport.getBoundingClientRect().width)));
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const points = useMemo<InspectablePoint[]>(() => [
    ...data.historical.map(point => ({
      date: point.date,
      balanceMinor: point.closingBalanceMinor,
      classification: "Actual" as const,
      movements: point.movements ?? [],
    })),
    ...data.forecast.map(point => ({
      date: point.date,
      balanceMinor: point.closingBalanceMinor,
      classification: "Forecast" as const,
      movements: point.movements,
    })),
  ], [data]);

  useEffect(() => {
    if (!selectionRequest) return;
    const index = points.findIndex(point => point.date === selectionRequest.date);
    if (index < 0) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setSelectedIndex(index);
      setHasInteracted(true);
      setAnnouncement(describePoint(points[index]!));
      chartRef.current?.focus({ preventScroll: true });
    });
    return () => { active = false; };
  }, [points, selectionRequest]);

  const geometry = useMemo(() => {
    const allValues = [
      ...points.map(point => point.balanceMinor),
      ...data.forecast.flatMap(point => [point.lowerIllustrativeMinor, point.upperIllustrativeMinor]),
    ];
    const yTicks = createNiceNumberTicks(allValues, 5);
    const min = yTicks[0]!;
    const max = yTicks.at(-1)!;
    const height = chartWidth < 520 ? 340 : 420;
    const plot = { left: chartWidth < 520 ? 56 : 76, right: chartWidth < 520 ? 12 : 22, top: 28, bottom: 54 };
    const plotWidth = chartWidth - plot.left - plot.right;
    const plotHeight = height - plot.top - plot.bottom;
    const x = (index: number) => plot.left + (index / Math.max(points.length - 1, 1)) * plotWidth;
    const y = (value: number) => plot.top + ((max - value) / Math.max(max - min, 1)) * plotHeight;
    const actual = data.historical.map((point, index) => ({ x: x(index), y: y(point.closingBalanceMinor) }));
    const forecastStart = data.historical.length - 1;
    const forecast = [
      { x: x(forecastStart), y: y(data.historical.at(-1)?.closingBalanceMinor ?? 0) },
      ...data.forecast.map((point, index) => ({ x: x(forecastStart + index + 1), y: y(point.closingBalanceMinor) })),
    ];
    const upper = data.forecast.map((point, index) => ({ x: x(forecastStart + index + 1), y: y(point.upperIllustrativeMinor) }));
    const lower = data.forecast.map((point, index) => ({ x: x(forecastStart + index + 1), y: y(point.lowerIllustrativeMinor) })).reverse();
    const bandStart = { x: x(forecastStart), y: y(data.historical.at(-1)?.closingBalanceMinor ?? 0) };
    return {
      min,
      max,
      height,
      plot,
      x,
      y,
      actualPath: pointsToPath(actual),
      forecastPath: pointsToPath(forecast),
      bandPath: pointsToPath([bandStart, ...upper, ...lower]) + " Z",
      yTicks,
    };
  }, [chartWidth, data, points]);

  const selected = points[Math.min(selectedIndex, points.length - 1)]!;
  const selectedX = geometry.x(selectedIndex);
  const selectedY = geometry.y(selected.balanceMinor);
  const movementSummary = selected.movements.filter(movement => movement.amountMinor !== 0);
  const trend = points.at(-1)!.balanceMinor >= points[0]!.balanceMinor ? "higher" : "lower";
  const forecastLow = Math.min(...data.forecast.map(point => point.closingBalanceMinor));
  const eventMarkers = useMemo(() => selectForecastEventMarkers(points, data.historical.length), [data.historical.length, points]);

  function indexFromPointer(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / Math.max(bounds.width, 1)) * chartWidth;
    const ratio = (svgX - geometry.plot.left) / (chartWidth - geometry.plot.left - geometry.plot.right);
    const index = Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1));
    return index;
  }

  function selectFromPointer(event: PointerEvent<SVGSVGElement>) {
    setSelectedIndex(indexFromPointer(event));
    setHasInteracted(true);
  }

  function selectFromTap(event: PointerEvent<SVGSVGElement>) {
    const index = indexFromPointer(event);
    setSelectedIndex(index);
    setHasInteracted(true);
    setAnnouncement(describePoint(points[index]!));
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    let next = selectedIndex;
    if (event.key === "ArrowLeft") next -= 1;
    else if (event.key === "ArrowRight") next += 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = points.length - 1;
    else if (event.key === "Escape") next = data.historical.length - 1;
    else return;
    event.preventDefault();
    setHasInteracted(true);
    setSelectedIndex(Math.max(0, Math.min(points.length - 1, next)));
    setAnnouncement(describePoint(points[Math.max(0, Math.min(points.length - 1, next))]!));
  }

  const yTicks = [...geometry.yTicks].reverse();
  const xTickCount = chartWidth < 520 ? 3 : 6;
  const xTicks = [...new Set(Array.from({ length: xTickCount }, (_, index) => Math.round((index / (xTickCount - 1)) * (points.length - 1))))];
  const currentPosition = data.historical.at(-1)!.closingBalanceMinor;
  const projectedPosition = data.forecast.at(-1)!.closingBalanceMinor;

  return (
    <section className="cashflow-chart-card" aria-labelledby={titleId}>
      <div className="cashflow-chart-heading">
        <div>
          <h2 id={titleId}>Cash position over time</h2>
          <p id={descriptionId}>Historical balances and projected closing cash.</p>
        </div>
        <div className="cashflow-chart-legend" aria-label="Chart legend">
          <span><i className="cashflow-legend-line cashflow-legend-line--actual" />Actual</span>
          <span><i className="cashflow-legend-line cashflow-legend-line--forecast" />Projected</span>
          <span><i className="cashflow-legend-band" />Illustrative range</span>
        </div>
      </div>

      <p className="cashflow-chart-summary cashflow-sr-only">
        The period starts at {exactCurrency(points[0]!.balanceMinor)}. The current aggregate ledger cash position is {exactCurrency(currentPosition)} and the final projected position is {exactCurrency(projectedPosition)}. Cash is projected to finish {trend} than at the start of the period. The lowest projected closing position is {exactCurrency(forecastLow)}. Restricted balances and non-GBP accounts are excluded; aggregate ledger cash is not the same as available-to-spend funds.
      </p>
      <p id={instructionsId} className="cashflow-sr-only">Use left and right arrow keys to inspect dates. Home and End move to the first and last date. Escape returns to the valuation date.</p>
      <p className="cashflow-sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

      <div className="cashflow-chart-viewport" ref={viewportRef}>
        <svg
          ref={chartRef}
          className="cashflow-chart"
          viewBox={`0 0 ${chartWidth} ${geometry.height}`}
          role="img"
          aria-labelledby={`${titleId} ${descriptionId}`}
          aria-describedby={instructionsId}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerMove={selectFromPointer}
          onPointerDown={selectFromTap}
        >
          {yTicks.map((tick) => {
            const y = geometry.y(tick);
            return <g key={`y-${tick}`} aria-hidden="true">
              <line className="cashflow-gridline" x1={geometry.plot.left} x2={chartWidth - geometry.plot.right} y1={y} y2={y} />
              <text className="cashflow-axis-label cashflow-axis-label--y" x={geometry.plot.left - 12} y={y + 4}>{compactCurrency(tick)}</text>
            </g>;
          })}
          {xTicks.map(index => <text key={`x-${index}`} aria-hidden="true" className="cashflow-axis-label cashflow-axis-label--x" x={geometry.x(index)} y={geometry.height - 20}>{formatDate(points[index]!.date)}</text>)}

          <path className="cashflow-forecast-band" d={geometry.bandPath} aria-hidden="true" />
          <path className="cashflow-actual-line" d={geometry.actualPath} aria-hidden="true" />
          <path className="cashflow-forecast-line" d={geometry.forecastPath} aria-hidden="true" />

          <line className="cashflow-today-rule" x1={geometry.x(data.historical.length - 1)} x2={geometry.x(data.historical.length - 1)} y1={geometry.plot.top} y2={geometry.height - geometry.plot.bottom} aria-hidden="true" />
          <text className="cashflow-today-label" x={geometry.x(data.historical.length - 1)} y={18} aria-hidden="true">Valuation date</text>

          {eventMarkers.map(marker => marker.classification === "confirmed"
            ? <rect key={`marker-${marker.pointIndex}`} className="cashflow-event-marker cashflow-event-marker--confirmed" x={geometry.x(marker.pointIndex) - 4.5} y={geometry.y(points[marker.pointIndex]!.balanceMinor) - 4.5} width="9" height="9" rx="1" aria-hidden="true" />
            : <circle key={`marker-${marker.pointIndex}`} className="cashflow-event-marker cashflow-event-marker--estimated" cx={geometry.x(marker.pointIndex)} cy={geometry.y(points[marker.pointIndex]!.balanceMinor)} r="4.5" aria-hidden="true" />)}

          {hasInteracted && <>
            <line className="cashflow-crosshair" x1={selectedX} x2={selectedX} y1={geometry.plot.top} y2={geometry.height - geometry.plot.bottom} aria-hidden="true" />
            <circle className={`cashflow-selected-point cashflow-selected-point--${selected.classification.toLowerCase()}`} cx={selectedX} cy={selectedY} r="6" aria-hidden="true" />
          </>}
          {!hasInteracted && <circle className="cashflow-current-point" cx={geometry.x(data.historical.length - 1)} cy={geometry.y(currentPosition)} r="5" aria-hidden="true" />}
        </svg>

        {hasInteracted && <div className="cashflow-tooltip" style={{ left: `${Math.min(chartWidth - 156, Math.max(156, selectedX))}px`, top: `${Math.max(30, (selectedY / geometry.height) * 100 - 4)}%` }}>
          <p className="cashflow-tooltip-date">{formatDate(selected.date, true)}</p>
          <p className="cashflow-tooltip-value">{exactCurrency(selected.balanceMinor)}</p>
          <p className="cashflow-tooltip-classification">{selected.classification === "Forecast" ? "Projected" : "Actual"} closing cash</p>
          {movementSummary.length > 0 && <ul>{movementSummary.map(movement => <li key={movement.id}>
            <span><b>{movement.label}</b><small>{movement.classification} {movement.direction}</small></span>
            <strong>{movement.direction === "outflow" ? "−" : "+"}{exactCurrency(Math.abs(movement.amountMinor))}</strong>
          </li>)}</ul>}
        </div>}
      </div>

      <div className="cashflow-event-key" aria-label="Forecast event marker legend">
        <span><i className="cashflow-event-key__confirmed" />Confirmed movement</span>
        <span><i className="cashflow-event-key__estimated" />Material estimated movement</span>
      </div>

      <div className="cashflow-chart-footer">
        <details>
          <summary>Forecast scope and assumptions</summary>
          <p>Illustrative range reflects documented synthetic timing and amount assumptions; it is not a statistical confidence interval. Restricted balances and non-GBP accounts are excluded. Aggregate ledger cash is not the same as available-to-spend funds.</p>
        </details>
        <Button variant="secondary" type="button" aria-expanded={showTable} aria-controls={tableId} onClick={() => setShowTable(value => !value)}>
          {showTable ? "Hide data table" : "View as table"}
        </Button>
      </div>

      {showTable && <div className="cashflow-table-wrap" id={tableId}>
        <table className="cashflow-data-table">
          <caption>Daily aggregate ledger cash position in GBP</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Classification</th><th scope="col">Closing cash</th><th scope="col">Lower illustrative projection</th><th scope="col">Upper illustrative projection</th><th scope="col">Movements</th></tr></thead>
          <tbody>{points.map(point => <tr key={`${point.classification}-${point.date}`}>
            <th scope="row">{formatDate(point.date, true)}</th>
            <td>{point.classification}</td>
            <td>{exactCurrency(point.balanceMinor)}</td>
            <td>{point.classification === "Forecast" ? exactCurrency(data.forecast.find(({ date }) => date === point.date)!.lowerIllustrativeMinor) : "Not applicable"}</td>
            <td>{point.classification === "Forecast" ? exactCurrency(data.forecast.find(({ date }) => date === point.date)!.upperIllustrativeMinor) : "Not applicable"}</td>
            <td>{point.movements.length
              ? point.movements.map(movement => `${movement.label}: ${movement.direction === "outflow" ? "−" : "+"}${exactCurrency(Math.abs(movement.amountMinor))} (${movement.classification})`).join("; ")
              : point.classification === "Actual" ? "Movement detail unavailable — synthetic closing balance" : "No modelled movement"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  );
}

function describePoint(point: InspectablePoint) {
  const movements = point.movements.map((movement) =>
    `${movement.label}, ${movement.classification} ${movement.direction}, ${exactCurrency(Math.abs(movement.amountMinor))}`,
  ).join(". ");
  return `${formatDate(point.date, true)}. ${point.classification} closing cash ${exactCurrency(point.balanceMinor)}.${movements ? ` ${movements}.` : ""}`;
}
