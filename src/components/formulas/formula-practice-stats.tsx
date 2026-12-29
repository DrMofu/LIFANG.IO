"use client";

import { useLanguage } from "@/components/i18n/language-provider";
import { typicalTimeDescription } from "@/lib/i18n/english-copy";
import { MetricText } from "@/components/ui/metric-text";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildFormulaTimeDistribution, buildSmoothDistributionCurve, layoutDistributionOverlay } from "@/lib/formulas/formula-time-distribution";
import { useFormulaDistributionAnimation } from "@/components/formulas/use-formula-distribution-animation";
import { calculateAverageTime, describeAverageTimeSettings, type AverageTimeSettings } from "@/lib/records/average-time";
import { calculateTps, formatTps } from "@/lib/records/tps";
import { fmtShort } from "@/lib/utils/format";

type Props = {
  times: readonly number[];
  count: number;
  moves: number;
  bestMs?: number;
  averageSettings: AverageTimeSettings;
  todayPracticeCount: number;
  compact?: boolean;
};

const WIDTH = 348;
const LEFT = 20;
export const FormulaPracticeStats = memo(function FormulaPracticeStats({ times, count, moves, bestMs, averageSettings, todayPracticeCount, compact = false }: Props) {
  const { t, locale } = useLanguage();
  const chartId = useId().replaceAll(":", "");
  const [history, setHistory] = useState(() => ({ times, count, distribution: buildFormulaTimeDistribution(times) }));
  if (history.times !== times || history.count !== count) {
    const unchanged = history.count === count && history.times.length === times.length
      && history.times.every((time, index) => time === times[index]);
    setHistory({ times, count, distribution: unchanged ? history.distribution
      : buildFormulaTimeDistribution(times, count >= history.count ? history.distribution ?? undefined : undefined, count > history.count) });
  }
  const distribution = history.distribution;
  const frame = useFormulaDistributionAnimation(distribution);
  const chartRef = useRef<HTMLElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<SVGTextElement>(null);
  const hasChart = !!distribution && !!frame;
  const [{ chartWidth, summaryWidth, overlap, labelWidth }, setLayout] = useState({
    chartWidth: WIDTH, summaryWidth: 0, overlap: 0, labelWidth: 0,
  });

  useLayoutEffect(() => {
    const chart = chartRef.current;
    const summary = summaryRef.current;
    const label = labelRef.current;
    if (!chart || !summary || !label) return;

    const measure = () => {
      const bounds = chart.getBoundingClientRect();
      if (!bounds.width) return;
      const stats = summary.getBoundingClientRect();
      const next = {
        chartWidth: bounds.width,
        summaryWidth: stats.width,
        overlap: Math.max(0, stats.bottom - bounds.top),
        labelWidth: Math.ceil(label.getComputedTextLength()),
      };
      setLayout(old => old.chartWidth === next.chartWidth && old.summaryWidth === next.summaryWidth
        && old.overlap === next.overlap && old.labelWidth === next.labelWidth ? old : next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(chart);
    observer.observe(summary);
    observer.observe(label);
    observer.observe(chart.parentElement!);
    measure();
    return () => observer.disconnect();
  }, [hasChart, compact]);

  const recentListRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = recentListRef.current;
    const side = list?.closest<HTMLElement>(".fm-side");
    const row = list?.firstElementChild;
    if (compact || !list || !side || !row) return;

    const updateListHeight = () => {
      const rowHeight = row.getBoundingClientRect().height;
      if (!rowHeight) return;
      // Use unscrolled panel coordinates so scrolling cannot change the row count.
      const listTop = list.getBoundingClientRect().top - side.getBoundingClientRect().top + side.scrollTop;
      let bottomInset = parseFloat(getComputedStyle(side).paddingBottom);
      for (let element = list.parentElement; element && element !== side; element = element.parentElement) {
        const style = getComputedStyle(element);
        bottomInset += parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
      }
      const available = Math.max(0, side.clientHeight - listTop - bottomInset);
      const visibleRows = Math.max(1, Math.floor(available / 42));
      list.style.setProperty("--fm-row-height", `${Math.max(42, Math.min(44, available / visibleRows))}px`);
      list.style.setProperty("--fm-visible-rows", String(visibleRows));
    };

    const observer = new ResizeObserver(updateListHeight);
    for (let element: Element | null = list; element; element = element.parentElement) {
      observer.observe(element);
      if (element === side) break;
    }
    for (const child of side.children) observer.observe(child);
    observer.observe(row);
    window.addEventListener("resize", updateListHeight);
    window.visualViewport?.addEventListener("resize", updateListHeight);
    updateListHeight();
    return () => {
      observer.disconnect();
      list.style.removeProperty("--fm-row-height");
      list.style.removeProperty("--fm-visible-rows");
      window.removeEventListener("resize", updateListHeight);
      window.visualViewport?.removeEventListener("resize", updateListHeight);
    };
  }, [times, chartWidth, compact]);

  const average = useMemo(() => calculateAverageTime(times, averageSettings), [times, averageSettings]);
  const recentHeader = (
    <div className="fm-stats-head">
      <div className="practice-title-line">
        <h3 className="practice-card-title">{t("最近记录")}</h3>
        <span className="practice-kicker" aria-hidden="true">RECENT</span>
      </div>
      {hasChart && (
        <div className="fm-score-anchor">
          <div ref={summaryRef} className="fm-score-summary">
            <span className="formula-average-tag" tabIndex={0}>
              <span>{t("稳定")}</span>
              <span className="metric-value">{average == null ? "--" : fmtShort(average)}</span>
              <span className="formula-average-popover" role="tooltip">{locale === "en" ? typicalTimeDescription(averageSettings, "rep") : describeAverageTimeSettings(averageSettings)}</span>
            </span>
            <span>
              <span>{t("最佳")}</span>
              <span className="metric-value">{bestMs == null ? "--" : fmtShort(bestMs)}</span>
            </span>
            <span aria-hidden={todayPracticeCount === 0}>
              <span>{t("今日")}</span>
              <span>
                <span className="metric-value">{todayPracticeCount}</span>{" "}
                {t(todayPracticeCount === 1 ? "formulaStats.rep" : "formulaStats.reps")}
              </span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
  if (!hasChart) {
    return (
      <div className="fm-stats-dashboard">
        {recentHeader}
        <section className="fm-stats-recent" aria-label={t("最近记录")}>
          <div className="fm-stats-empty">{t("暂无记录")}</div>
        </section>
      </div>
    );
  }
  const { samples, bins, recent } = distribution;
  const width = chartWidth;
  const right = width - 30;
  const bottom = compact ? 100 : 154;
  const chartHeight = compact ? 128 : 182;
  const { minMs, maxMs, xTicks } = frame;
  const latest = samples[samples.length - 1];
  const latestIsBest = latest === bestMs;
  const showCurve = samples.length >= 5;
  const x = (ms: number) => LEFT + (ms - minMs) / (maxMs - minMs) * (right - LEFT);
  const latestX = x(frame.latestMs);
  const { top, labelX, labelY, markerTop } = layoutDistributionOverlay({
    left: LEFT, right, bottom, latestX, labelWidth, summaryLeft: width - summaryWidth, overlap,
    heights: showCurve ? frame.heights : [],
  });
  const curve = showCurve ? buildSmoothDistributionCurve(frame.heights.map((height, index) => ({
    x: LEFT + index / (frame.heights.length - 1) * (right - LEFT),
    y: bottom - height * (bottom - top),
  }))) : "";
  const area = `${curve} L${right},${bottom} L${LEFT},${bottom} Z`;
  const latestLabel = `${fmtShort(latest)}${latestIsBest ? ` ${t("最佳")}` : ""}`;
  const rangeLabel = `${t("中位数")} ${(distribution.medianMs / 1000).toFixed(2)}s`;
  const medianX = x(frame.medianMs);
  // Leave room for the unit at the right and keep labels readable in narrow sidebars.
  const tickStride = Math.max(1, Math.ceil((xTicks.length - 1) / Math.max(2, Math.floor((right - LEFT) / 56))));
  const fastestRecentMs = Math.min(...recent);

  return (
    <div className="fm-stats-dashboard">
      {recentHeader}
      <section ref={chartRef} className={`fm-distribution${latestIsBest ? " is-best" : ""}`} aria-label={t("用时分布")}>
        <svg className="fm-distribution-chart" data-tooltip-bounds="" viewBox={`0 0 ${width} ${chartHeight}`} role="img" aria-label={[t("用时分布"), latestLabel, ...(showCurve ? [rangeLabel] : [])].join(locale === "en" ? ", " : "，")}>
          <desc>{t(showCurve ? "横轴为用时，曲线表示成绩集中程度，竖线表示上次成绩。中位数左侧的曲线区域加深。" : "横轴为用时，圆点表示每次成绩，竖线表示上次成绩。")}</desc>
          <defs>
            <linearGradient id={`${chartId}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--tech-blue)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--tech-blue)" stopOpacity="0.02" />
            </linearGradient>
            <clipPath id={`${chartId}-range`}>
              <rect x={LEFT} y={top} width={Math.max(0, medianX - LEFT)} height={bottom - top} />
            </clipPath>
          </defs>
          {[1 / 3, 2 / 3].map((ratio) => (
            <line key={ratio} className="fm-chart-grid" x1={LEFT} x2={right} y1={bottom - ratio * (bottom - top)} y2={bottom - ratio * (bottom - top)} />
          ))}
          {showCurve && <>
            <path fill={`url(#${chartId}-fill)`} d={area} />
            <path className="fm-chart-range" clipPath={`url(#${chartId}-range)`} d={area} />
            <path className="fm-chart-line" d={curve} />
          </>}
          {bins.map((bin) => (
            <rect className="fm-chart-bin-target" key={bin.startMs} x={x(bin.startMs)} y={top}
              width={x(bin.endMs) - x(bin.startMs)} height={bottom - top}
              data-tooltip={`${(bin.startMs / 1000).toFixed(2)} – ${(bin.endMs / 1000).toFixed(2)} s`}
              data-tooltip-detail={`${bin.count} / ${samples.length}  ·  ${Number((bin.count / samples.length * 100).toFixed(1))}%`}
            />
          ))}
          <line className="fm-chart-axis" x1={LEFT} x2={right} y1={bottom} y2={bottom} />
          {samples.length < 15 && samples.map((time, index) => showCurve ? (
            <line key={index} className="fm-chart-rug" x1={x(time)} x2={x(time)} y1={bottom + 2} y2={bottom + 6} />
          ) : (
            <circle key={index} className="fm-chart-sample" cx={x(time)} cy={bottom} r={3} />
          ))}
          {xTicks.map(({ value: tick, opacity }, index) => index % tickStride === 0 && (
            <g key={tick} opacity={tick < minMs || tick > maxMs ? 0 : opacity}>
              <line className="fm-chart-axis" x1={x(tick)} x2={x(tick)} y1={bottom} y2={bottom + 4} />
              <text className="fm-chart-label" x={x(tick)} y={bottom + 20} textAnchor="middle">{Number((tick / 1000).toFixed(2))}</text>
            </g>
          ))}
          <text className="fm-chart-label" x={width - 1} y={bottom + 20} textAnchor="end">s</text>
          <text ref={labelRef} className="fm-chart-result" x={labelX} y={labelY}><MetricText as="tspan">{latestLabel}</MetricText></text>
          <g className="fm-chart-latest">
            <line x1={latestX} x2={latestX} y1={markerTop} y2={bottom} />
            <circle cx={latestX} cy={bottom} r={4.5} />
          </g>
        </svg>
      </section>
      <section className="fm-stats-recent" aria-label={t("最近记录")}>
        <ol
          ref={recentListRef}
          className="hist-list-no-moves"
          tabIndex={0}
          aria-label={t("最近记录")}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") event.stopPropagation();
          }}
        >
          {recent.map((time, index) => {
            const isBest = time === bestMs;
            const number = count - index;
            return (
              <li key={`${number}-${time}`} className={`hist-row fm-stat-row${isBest ? " best" : ""}`}>
                <span className="hr-i">#{String(number).padStart(3, "0")}</span>
                <span className="hr-track" aria-hidden="true">
                  <span className="hr-bar" style={{ width: `${Math.max(12, fastestRecentMs / time * 100)}%` }} />
                </span>
                <span className="hr-tps">{formatTps(calculateTps(moves, time))} <small>TPS</small></span>
                <span className="hr-t" aria-label={isBest ? `${t("最佳")} ${(time / 1000).toFixed(2)}s` : undefined}>{fmtShort(time)}</span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
});
