"use client";
import { readArchiveHistory, readRecentCfop } from "@/lib/records/indexed-archives";
import { TrendScatter, useTrendTouch } from "@/components/records/trend-scatter";
import { trendSamples } from "@/lib/records/trend-sampling";
import { MetricText } from "@/components/ui/metric-text";
import { phaseMetricDelta } from "@/lib/records/phase-metrics";
import { useLanguage } from "@/components/i18n/language-provider";
import { englishCount, trendLabels, typicalTimeDescription } from "@/lib/i18n/english-copy";
import { SolveRecordDetails, SOLVE_RECORD_TIP_HEIGHT, SOLVE_RECORD_TIP_WIDTH } from "@/components/records/solve-record-details";
import { LocalDataPage } from "@/components/shell/app-shell";
import {
  calculateAverageTime, loadAverageTimeSettings, rollingAverageValues, trimmedMean, type AverageTimeSettings,
} from "@/lib/records/average-time";
import {
  getDailyLevelExcludedSolveIndexes,
  getLocalDateKey,
  summarizePracticeDays,
  loadDailyLevels,
  loadDailyPracticeSecondsWithPendingSession,
  archiveView, type ArchiveView,
  MISSING_HISTORY_VALUE,
  subscribeStatisticsArchiveChange,
  type DailyLevelEntry,
  type DailyPracticeEntry,
  type SolveHistoryEntry,
} from "@/lib/records/solve-history";
import { calculatePhaseTps, calculateTps, formatTps } from "@/lib/records/tps";
import { CFOP_PHASE_COLORS, fmtSolveDate, type CfopPhaseKey } from "@/lib/training/practice-model";
import { fmtShort } from "@/lib/utils/format";
import Link from "next/link";
import { localizedPath } from "@/lib/i18n/i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";

const monthName = new Intl.DateTimeFormat("en-US", { month: "short" });
const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

type CfopAverageSize = 5 | 20 | 100;
type TrendMetric = "time" | "moves" | "tps";
type TrendPhaseFilter = "all" | CfopPhaseKey;
type TrendRangeFilter = "all" | "100" | "500" | "1000";
type DailyLevelRangeFilter = "all" | "100" | "30" | "7";

const DAILY_LEVEL_RANGE_OPTIONS: Array<{ key: DailyLevelRangeFilter; label: string }> = [
  { key: "all", label: "全部" },
  { key: "100", label: "100天" },
  { key: "30", label: "30天" },
  { key: "7", label: "7天" },
];

const CFOP_AVERAGE_SIZES: CfopAverageSize[] = [5, 20, 100];
const CFOP_OVERVIEW_PHASES = [
  { key: "cross", name: "Cross" },
  { key: "f2l", name: "F2L" },
  { key: "oll", name: "OLL" },
  { key: "pll", name: "PLL" },
] as const;
const TREND_PHASE_FILTERS: Array<{ key: TrendPhaseFilter; label: string }> = [
  { key: "all", label: "全部" },
  { key: "cross", label: "C" },
  { key: "f2l", label: "F" },
  { key: "oll", label: "O" },
  { key: "pll", label: "P" },
];
const TREND_METRIC_FILTERS: Array<{ key: TrendMetric; label: string }> = [
  { key: "time", label: "用时" },
  { key: "moves", label: "步数" },
  { key: "tps", label: "TPS" },
];
const TREND_RANGE_LIMITS: Array<{ key: Exclude<TrendRangeFilter, "all">; label: string; count: number }> = [
  { key: "100", label: "最近100次", count: 100 },
  { key: "500", label: "最近500次", count: 500 },
  { key: "1000", label: "最近1000次", count: 1000 },
];

const TREND_PHASE_FILTER_NAMES: Record<TrendPhaseFilter, string> = {
  all: "全部",
  cross: "C",
  f2l: "F",
  oll: "O",
  pll: "P",
};

const TREND_PHASE_DROPDOWN_LABELS: Record<TrendPhaseFilter, string> = {
  all: "全阶段",
  cross: "Cross",
  f2l: "F2L",
  oll: "OLL",
  pll: "PLL",
};

type TrendCfopTip = {
  entry: SolveHistoryEntry;
  pointNumber: number;
  pointIndex: number;
  left: number;
  top: number;
  arrowLeft: number;
  placement: "above" | "below";
};

type HeatmapTip = {
  count: number;
  practiceSeconds: number | null;
  dateLabel: string;
  left: number;
  top: number;
};

type HeatmapCell = {
  date: Date;
  count: number;
  practiceSeconds: number | null;
  heatSeconds: number;
  isFuture: boolean;
};

type DailyLevelTip = {
  entry: DailyLevelEntry;
  followTable?: boolean;
  left: number;
  top: number;
  arrowLeft: number;
  placement: "above" | "below";
};

const CHART_TIPS = {
  trend: { selector: ".st-trend", width: SOLVE_RECORD_TIP_WIDTH, height: SOLVE_RECORD_TIP_HEIGHT },
  daily: { selector: ".dl-chart-column", width: 204, height: 210 },
};
const TIP_GAP = 12;
const TIP_MARGIN = 14;
type ChartSize = { width: number; height: number };
const HEATMAP_TIP_WIDTH = 178;
const HEATMAP_TIP_MARGIN = 12;
const HEATMAP_FULL_SECONDS = 60 * 60;
const HEATMAP_MIN_WEEKS = 16;
const HEATMAP_TABLET_CELL_SIZE = 18;
const HEATMAP_DESKTOP_CELL_SIZE = 22;
const DL_HOVER_SCROLL_DELAY_MS = 120;
const TREND_DOMAIN_MIN_POINTS = 40;
const TREND_DOMAIN_UPPER_QUANTILE = 0.99;
const TREND_RANGE_PADDING_RATIO = 0.01;
const TREND_MIN_PADDING: Record<TrendMetric, number> = {
  time: 80,
  moves: 2,
  tps: 0.2,
};

function getChartTipPosition(point: SVGCircleElement | SVGSVGElement, chart: keyof typeof CHART_TIPS, anchor?: ChartPoint): Pick<TrendCfopTip, "left" | "top" | "arrowLeft" | "placement"> {
  const { selector, width, height } = CHART_TIPS[chart];
  const rect = point.getBoundingClientRect();
  const anchorX = anchor?.x ?? rect.left + rect.width / 2;
  const anchorY = anchor?.y ?? rect.top + rect.height / 2;
  const chartRight = point.closest(selector)?.getBoundingClientRect().right ?? window.innerWidth;
  const maxLeft = Math.min(chartRight, window.innerWidth) - width - TIP_MARGIN;
  const left = Math.max(TIP_MARGIN, Math.min(maxLeft, anchorX - width / 2));
  const arrowLeft = Math.min(width - 22, Math.max(22, anchorX - left));
  const maxTop = window.innerHeight - height - TIP_MARGIN;
  const placement = anchorY > height + TIP_GAP + TIP_MARGIN ? "above" : "below";
  const idealTop = placement === "above"
    ? anchorY - height - TIP_GAP
    : anchorY + TIP_GAP;
  const top = Math.min(maxTop, Math.max(TIP_MARGIN, idealTop));
  return { left, top, arrowLeft, placement };
}

function revealDailyLevelRow(table: HTMLTableElement | null, index: number, behavior: ScrollBehavior = "instant") {
  const scroller = table?.tBodies[0];
  const row = scroller?.rows[index];
  if (!scroller || !row) return;

  const { top, bottom } = row.getBoundingClientRect();
  const viewport = scroller.getBoundingClientRect();
  if (top < viewport.top - 0.5) scroller.scrollBy({ top: top - viewport.top, behavior });
  else if (bottom > viewport.bottom + 0.5) scroller.scrollBy({ top: bottom - viewport.bottom, behavior });
}

function fmtStatsTime(ms: number | null) {
  if (ms == null || Number.isNaN(ms)) return "—";
  const totalCentiseconds = Math.round(ms / 10);
  const minutes = Math.floor(totalCentiseconds / 6000);
  const seconds = Math.floor((totalCentiseconds % 6000) / 100);
  const centiseconds = totalCentiseconds % 100;
  if (minutes > 0) return `${minutes}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
  return `${seconds}.${String(centiseconds).padStart(2, "0")}`;
}

function fmtTrendValue(value: number | null, metric: TrendMetric) {
  if (value == null || Number.isNaN(value)) return "—";
  if (metric === "tps") return `${formatTps(value)} TPS`;
  if (metric === "moves") {
    const displayValue = Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
    return `${displayValue}步`;
  }
  return fmtShort(value);
}

function fmtTrendAxisValue(value: number, metric: TrendMetric) {
  return String(metric === "time" ? value / 1000 : value);
}

function fmtMoveCount(moves: number | undefined) {
  return typeof moves === "number" && Number.isFinite(moves) ? `${moves}步` : MISSING_HISTORY_VALUE;
}

function fmtPracticeDuration(seconds: number, format: "total" | "compact", en: boolean) {
  if (seconds > 0 && seconds < 60) return seconds < 0.005 ? "<0.01s" : fmtShort(seconds * 1000);
  if (format === "compact") return en ? `${Math.round(seconds / 60)} min` : `${Math.round(seconds / 60)}分钟`;
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return en ? `${hours}h ${minutes}m` : `${hours}小时${minutes}分钟`;
}

function averageDailyLevelMoves(entry: DailyLevelEntry, excluded: ReadonlySet<number>) {
  let total = 0;
  let count = 0;
  entry.solves.forEach(({ moves }, index) => {
    if (excluded.has(index) || moves == null || !Number.isFinite(moves)) return;
    total += moves;
    count++;
  });
  return count ? Math.round(total / count) : undefined;
}

function trendAxisScale(min: number, max: number, metric: TrendMetric) {
  const unit = metric === "time" ? 1000 : 1;
  const displayMin = min / unit;
  const displayMax = max / unit;
  const minStep = metric === "moves" ? 1 : 0.1;
  const roughStep = Math.max(minStep, (displayMax - displayMin) / 8);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 5, 10].find((factor) => factor * magnitude >= roughStep) ?? 10) * magnitude;
  const first = Math.max(0, Math.floor(displayMin / step));
  const last = Math.max(first + 1, Math.ceil(displayMax / step));
  const intervals = last - first;
  const stride = Math.ceil((intervals + 1) / 5);
  return {
    min: first * step * unit,
    max: last * step * unit,
    ticks: Array.from({ length: Math.floor(intervals / stride) + 1 }, (_, index) =>
      Number(((last - index * stride) * step * unit).toFixed(6)),
    ),
  };
}

function averageOfSolves(values: number[], sampleSize: CfopAverageSize) {
  return trimmedMean(values, Math.ceil(sampleSize / 20));
}

function formatStableScoreMeta(settings: AverageTimeSettings) {
  if (settings.method === "arithmetic") return `最近 ${settings.sampleSize} 次算术平均`;
  if (settings.method === "median") return `最近 ${settings.sampleSize} 次中位数`;

  const removed: string[] = [];
  if (settings.trimBest > 0) removed.push(`最快 ${settings.trimBest} 次`);
  if (settings.trimWorst > 0) removed.push(`最慢 ${settings.trimWorst} 次`);
  return removed.length > 0 ? `最近 ${settings.sampleSize} 次去掉${removed.join("和")}` : `最近 ${settings.sampleSize} 次去极值平均`;
}

function trendDomain(points: number[], metric: TrendMetric) {
  // This array is the filtered copy, so sorting it leaves the plotted order intact.
  points.sort((a, b) => a - b);
  const domainMin = points[0];
  const rawMax = points[points.length - 1];
  const domainMax = points.length >= TREND_DOMAIN_MIN_POINTS
    ? points[Math.round((points.length - 1) * TREND_DOMAIN_UPPER_QUANTILE)]
    : rawMax;
  const range = Math.max(1, domainMax - domainMin);
  const padding = Math.max(range * TREND_RANGE_PADDING_RATIO, TREND_MIN_PADDING[metric]);
  return {
    best: metric === "tps" ? rawMax : domainMin,
    min: Math.max(0, domainMin - padding),
    max: domainMax + padding,
  };
}

function sampledTickIndexes(length: number, targetCount: number) {
  if (length <= 0) return [];
  if (length <= targetCount) return Array.from({ length }, (_, index) => index);
  const count = Math.max(2, targetCount);
  return Array.from(
    new Set(Array.from({ length: count }, (_, index) => Math.round((index * (length - 1)) / (count - 1)))),
  );
}

function trendTickIndexes(length: number, plotWidth: number) {
  const targetCount = clampStatsInteger(Math.floor(plotWidth / 90) + 1, 2, 5);
  const indexes = sampledTickIndexes(length, targetCount);
  if (length <= targetCount) return indexes;
  const interval = (length - 1) / (targetCount - 1);
  const rounding = Math.max(1, 10 ** Math.floor(Math.log10(interval / 3)));
  return indexes.map((index) => (
    index === 0 || index === length - 1 ? index : Math.round((index + 1) / rounding) * rounding - 1
  ));
}

type ChartPoint = { x: number; y: number };

function createMonotoneCubicPath(coords: ChartPoint[]) {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;

  const dx = coords.slice(0, -1).map((point, index) => Math.max(0.0001, coords[index + 1].x - point.x));
  const secants = dx.map((width, index) => (coords[index + 1].y - coords[index].y) / width);
  const slopes = coords.map((_, index) => {
    if (index === 0) return secants[0];
    if (index === coords.length - 1) return secants[secants.length - 1];
    const prev = secants[index - 1];
    const next = secants[index];
    if (prev * next <= 0) return 0;
    const prevWidth = dx[index - 1];
    const nextWidth = dx[index];
    const w1 = 2 * nextWidth + prevWidth;
    const w2 = nextWidth + 2 * prevWidth;
    return (w1 + w2) / (w1 / prev + w2 / next);
  });

  for (let index = 0; index < secants.length; index++) {
    const secant = secants[index];
    if (secant === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      continue;
    }
    const alpha = slopes[index] / secant;
    const beta = slopes[index + 1] / secant;
    const magnitude = alpha * alpha + beta * beta;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      slopes[index] = scale * alpha * secant;
      slopes[index + 1] = scale * beta * secant;
    }
  }

  return coords.slice(1).reduce((path, point, index) => {
    const prev = coords[index];
    const width = dx[index];
    const cp1x = prev.x + width / 3;
    const cp1y = prev.y + (slopes[index] * width) / 3;
    const cp2x = point.x - width / 3;
    const cp2y = point.y - (slopes[index + 1] * width) / 3;
    return `${path} C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }, `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`);
}

function createSegmentedMonotoneCubicPath(
  values: Array<number | null>, width: number,
  pointForValue: (value: number, index: number) => ChartPoint,
) {
  const paths: string[] = [];
  let segment: ChartPoint[] = [];
  let previous = -1;
  for (const index of trendSamples(values, width)) {
    // Never draw a line through a skipped run of missing phase data.
    for (let i = previous + 1; i < index; i++) {
      if (values[i] === null && segment.length) {
        paths.push(createMonotoneCubicPath(segment));
        segment = [];
        break;
      }
    }
    segment.push(pointForValue(values[index]!, index));
    previous = index;
  }
  if (segment.length) paths.push(createMonotoneCubicPath(segment));
  return paths.join(" ");
}

function phaseDuration(entry: SolveHistoryEntry, key: CfopPhaseKey) {
  return phaseMetricDelta(entry.cfop, key);
}

function phaseMoveCount(entry: SolveHistoryEntry, key: CfopPhaseKey) {
  return phaseMetricDelta(entry.cfopMoves, key);
}

function trendPointValue(entry: SolveHistoryEntry, metric: TrendMetric, phaseFilter: TrendPhaseFilter) {
  if (metric === "tps") {
    return phaseFilter === "all"
      ? calculateTps(entry.moves, entry.ms)
      : calculatePhaseTps(phaseMoveCount(entry, phaseFilter), phaseDuration(entry, phaseFilter) ?? 0, phaseFilter);
  }
  if (phaseFilter !== "all") {
    return metric === "moves" ? phaseMoveCount(entry, phaseFilter) : phaseDuration(entry, phaseFilter);
  }
  if (metric === "moves") {
    return typeof entry.moves === "number" && Number.isFinite(entry.moves) && entry.moves > 0 ? entry.moves : null;
  }
  return entry.ms;
}

function clampStatsInteger(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function summarizeSolveRecords({ history, best }: ArchiveView, settings: AverageTimeSettings) {
  const latest5: number[] = [];
  const latest100: number[] = [];
  const stableSample: number[] = [];
  const { sampleSize } = settings;

  for (let index = 0; index < history.length; index++) {
    const ms = history[index].ms;
    if (!Number.isFinite(ms) || ms <= 0) continue;

    if (index < 5) latest5.push(ms);
    if (index < 100) latest100.push(ms);
    if (stableSample.length < sampleSize) stableSample.push(ms);
  }

  return {
    pb: best,
    ao5: history.length >= 5 ? averageOfSolves(latest5, 5) : null,
    stableScore: history.length >= sampleSize ? calculateAverageTime(stableSample, settings) : null,
    ao100: history.length >= 100 ? averageOfSolves(latest100, 100) : null,
  };
}

function useChartSize(hasPoints: boolean, initialSize: ChartSize) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState(initialSize);
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!hasPoints || !svg) return;
    const updateChartSize = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      setSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    updateChartSize();
    const observer = new ResizeObserver(updateChartSize);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasPoints]);
  return { ref, size };
}

function chartLayout(
  { width, height }: ChartSize,
  length: number,
  axis: ReturnType<typeof trendAxisScale>,
  metric: TrendMetric,
  padTop: number,
) {
  const yLabels = axis.ticks.map((tick) => fmtTrendAxisValue(tick, metric));
  const padLeft = Math.max(34, 10 + Math.max(...yLabels.map((label) => label.length)) * 8);
  const plotRight = width - 12;
  const plotBottom = height - 24;
  const plotWidth = Math.max(1, plotRight - padLeft);
  const plotHeight = plotBottom - padTop;
  const x = (index: number) => padLeft + plotWidth * (length === 1 ? 0.5 : index / (length - 1));
  const y = (value: number) => plotBottom - plotHeight * ((value - axis.min) / (axis.max - axis.min));
  function pointIndex(svg: SVGSVGElement, clientX: number) {
    const rect = svg.getBoundingClientRect();
    const svgX = (clientX - rect.left) * width / Math.max(1, rect.width);
    return Math.min(length - 1, Math.max(0, Math.round((svgX - padLeft) / plotWidth * (length - 1))));
  }
  return { axis, yLabels, padLeft, padTop, plotRight, plotBottom, plotWidth, plotHeight, x, y, pointIndex };
}

export function StatsApp() {
  return (
    <LocalDataPage recentHistory className="lf-stats-app">
      <StatsContent />
    </LocalDataPage>
  );
}

function StatsContent() {
  const { t, locale } = useLanguage();
  const [view, setView] = useState(() => archiveView()!);
  const [series, setSeries] = useState<{ view: ArchiveView; entries: SolveHistoryEntry[] } | null>(null);
  const [cfop, setCfop] = useState<{ view: ArchiveView; entries: SolveHistoryEntry[] } | null>(null);
  const [failedView, setFailedView] = useState<ArchiveView | null>(null);
  const [dailyLevels, setDailyLevels] = useState<DailyLevelEntry[]>(loadDailyLevels);
  const [dailyPractice, setDailyPractice] = useState<DailyPracticeEntry[]>(loadDailyPracticeSecondsWithPendingSession);
  const [cfopAverageSize, setCfopAverageSize] = useState<CfopAverageSize>(5);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>("time");
  const [trendPhaseFilter, setTrendPhaseFilter] = useState<TrendPhaseFilter>("all");
  const [trendRange, setTrendRange] = useState<TrendRangeFilter>("all");
  const [dailyLevelRange, setDailyLevelRange] = useState<DailyLevelRangeFilter>("all");
  const [averageSettings, setAverageSettings] = useState<AverageTimeSettings>(loadAverageTimeSettings);
  const [trendCfopTip, setTrendCfopTip] = useState<TrendCfopTip | null>(null);
  const [trendGuideIndex, setTrendGuideIndex] = useState<number | null>(null);
  const dailyLevelTableRef = useRef<HTMLTableElement | null>(null);
  const [selectedDailyLevelId, setSelectedDailyLevelId] = useState<string | null>(null);
  const trendMenuRef = useRef<HTMLDivElement>(null);
  const [openTrendDropdown, setOpenTrendDropdown] = useState<"metric" | "phase" | "range" | "dailyRange" | null>(null);
  const [heatmapTip, setHeatmapTip] = useState<HeatmapTip | null>(null);
  const [dailyLevelTip, setDailyLevelTip] = useState<DailyLevelTip | null>(null);
  const [isDailyHistoryOpen, setIsDailyHistoryOpen] = useState(false);
  const dailyHistoryDialogRef = useRef<HTMLDialogElement>(null);
  const dailyHistoryTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function refreshArchiveData() {
      setView(archiveView()!);
      setTrendCfopTip(null);
      setTrendGuideIndex(null);
      setDailyLevels(loadDailyLevels());
      setDailyPractice(loadDailyPracticeSecondsWithPendingSession());
      setAverageSettings(loadAverageTimeSettings());
    }

    return subscribeStatisticsArchiveChange(refreshArchiveData);
  }, []);

  useLayoutEffect(() => {
    const menu = trendMenuRef.current;
    const dropdown = menu?.parentElement;
    if (!openTrendDropdown || !menu || !dropdown) return;

    const positionMenu = () => {
      const { top, bottom } = dropdown.getBoundingClientRect();
      const below = window.innerHeight - bottom;
      dropdown.toggleAttribute("data-above", below < menu.offsetHeight + 18 && top > below);
    };
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !dropdown.contains(event.target)) setOpenTrendDropdown(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menu.contains(document.activeElement)) dropdown.querySelector("button")?.focus();
      setOpenTrendDropdown(null);
    };

    positionMenu();
    document.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      window.removeEventListener("keydown", handleKeyDown);
      dropdown.removeAttribute("data-above");
    };
  }, [openTrendDropdown]);

  const records = useMemo(() => summarizeSolveRecords(view, averageSettings), [averageSettings, view]);
  const en = locale === "en";
  const ao = en ? "Ao" : "AO";
  const stableScoreMeta = en ? typicalTimeDescription(averageSettings) : formatStableScoreMeta(averageSettings);
  const trendLineLabel = en ? (averageSettings.method === "median" ? "Rolling median" : "Rolling average") : t("成绩走势");
  const trendGuideLabel = en ? (averageSettings.method === "median" ? "Median" : "Avg.") : trendLineLabel;
  const trendRangeOptions = useMemo(
    () => [
      { key: "all" as const, label: t("显示全部") },
      ...TREND_RANGE_LIMITS.filter((range) => view.count >= range.count).map((range) => ({
        key: range.key,
        label: range.label,
      })),
    ],
    [view.count, t],
  );
  const effectiveTrendRange = trendRangeOptions.some((option) => option.key === trendRange) ? trendRange : "all";

  const rangeSize = effectiveTrendRange === "all" ? view.count : Number(effectiveTrendRange);
  const source = rangeSize <= view.history.length ? view.history
    : series?.view === view && series.entries.length >= rangeSize ? series.entries : null;

  useEffect(() => {
    let cancelled = false;
    void readRecentCfop(view).then(entries => {
      if (!cancelled) setCfop({ view, entries });
    }).catch(() => { if (!cancelled) setFailedView(view); });
    return () => { cancelled = true; };
  }, [view]);

  useEffect(() => {
    if (source) return;
    const controller = new AbortController();
    const { signal } = controller;
    void readArchiveHistory(view, rangeSize, signal).then(entries => {
      if (!signal.aborted) setSeries({ view, entries });
    }).catch(() => { if (!signal.aborted) setFailedView(view); });
    return () => controller.abort();
  }, [view, source, rangeSize]);

  const trend = useMemo(() => {
    const entries = source ? source.slice(0, rangeSize).reverse() : [];
    const points = entries.map((entry) => trendPointValue(entry, trendMetric, trendPhaseFilter));
    const domainPoints = points.filter((point): point is number => typeof point === "number");
    const pointCount = domainPoints.length;
    if (pointCount === 0) return { entries, points, pointCount, min: 0, max: 0, stableScore: [] as Array<number | null>, best: null as number | null };
    const trendAverageSettings = trendMetric === "tps" && averageSettings.method === "trimmed"
      ? { ...averageSettings, trimBest: averageSettings.trimWorst, trimWorst: averageSettings.trimBest }
      : averageSettings;
    const stableScore = rollingAverageValues(points, trendAverageSettings);
    return { entries, points, pointCount, stableScore, ...trendDomain(domainPoints, trendMetric) };
  }, [averageSettings, rangeSize, source, trendMetric, trendPhaseFilter]);
  const showTrendPb = trendPhaseFilter === "all";
  const { ref: trendSvgRef, size: trendChartSize } = useChartSize(trend.best != null, { width: 800, height: 294 });
  const trendPlot = useMemo(() => {
    const { points, min, max, best, stableScore } = trend;
    if (best == null) return null;
    const axis = trendAxisScale(min, max, trendMetric);
    const layout = chartLayout(trendChartSize, points.length, axis, trendMetric, 34);
    const { x, y, plotWidth } = layout;
    const pbIndex = showTrendPb && best >= axis.min && best <= axis.max ? points.lastIndexOf(best) : -1;
    return {
      ...layout,
      pointCount: trend.pointCount,
      xTickIndexes: trendTickIndexes(points.length, plotWidth),
      stableScorePath: createSegmentedMonotoneCubicPath(stableScore, plotWidth, (value, index) => ({ x: x(index), y: y(value) })),
      pbIndex,
    };
  }, [trend, trendChartSize, trendMetric, showTrendPb]);
  const activeTrendPointIndex = trendCfopTip?.pointIndex;
  const trendPhaseName = TREND_PHASE_FILTER_NAMES[trendPhaseFilter];
  const trendMetricName = trendMetric === "tps" ? "TPS" : trendMetric === "moves" ? t("步数") : t("用时");
  const labels = trendLabels(trendPhaseFilter === "all" ? "" : TREND_PHASE_DROPDOWN_LABELS[trendPhaseFilter], trendMetric);
  const trendSubjectName = en ? labels.subject : trendPhaseFilter === "all" ? trendMetricName : `${trendPhaseName}阶段${trendMetricName}`;
  function showTrendPoint(index: number) {
    const svg = trendSvgRef.current;
    const value = trend.points[index];
    if (!svg || !trendPlot || value == null || index === activeTrendPointIndex) return;
    const rect = svg.getBoundingClientRect();
    setTrendGuideIndex(index);
    setTrendCfopTip({
      entry: trend.entries[index], pointIndex: index, pointNumber: index + 1,
      ...getChartTipPosition(svg, "trend", {
        x: rect.left + trendPlot.x(index) * rect.width / trendChartSize.width,
        y: rect.top + trendPlot.y(value) * rect.height / trendChartSize.height,
      }),
    });
  }

  function inspectTrend(clientX: number, clientY: number, radius = 9) {
    const svg = trendSvgRef.current;
    if (!svg || !trendPlot) return;
    const { x, y, padLeft, plotWidth, axis } = trendPlot;
    const { points } = trend;
    const rect = svg.getBoundingClientRect();
    const px = (clientX - rect.left) * trendChartSize.width / rect.width;
    const py = (clientY - rect.top) * trendChartSize.height / rect.height;
    const scale = (points.length - 1) / plotWidth;
    const center = (px - padLeft) * scale;
    let nearest = -1, distance = radius ** 2;
    const end = Math.min(points.length - 1, Math.floor(center + radius * scale));
    for (let i = Math.max(0, Math.ceil(center - radius * scale)); i <= end; i++) {
      const value = points[i];
      if (value == null || value < axis.min || value > axis.max) continue;
      const d = (x(i) - px) ** 2 + (y(value) - py) ** 2;
      if (d <= distance) { nearest = i; distance = d; }
    }
    if (nearest >= 0) showTrendPoint(nearest);
    else {
      setTrendGuideIndex(Math.round(center));
      setTrendCfopTip(null);
    }
  }

  useTrendTouch(trendSvgRef, !!trendPlot, (x, y) => inspectTrend(x, y, 18), clearTrendHover);

  useEffect(() => {
    if (activeTrendPointIndex == null) return;

    function refreshTrendTipPosition() {
      setTrendCfopTip((current) => {
        if (!current) return current;
        const entry = trend.entries[current.pointIndex];
        const point = trendSvgRef.current?.querySelector<SVGCircleElement>(".trend-active-ring");
        if (!point || !entry) return current;
        return {
          ...current,
          entry,
          ...getChartTipPosition(point, "trend"),
        };
      });
    }

    window.addEventListener("scroll", refreshTrendTipPosition, true);
    window.addEventListener("resize", refreshTrendTipPosition);
    return () => {
      window.removeEventListener("scroll", refreshTrendTipPosition, true);
      window.removeEventListener("resize", refreshTrendTipPosition);
    };
  }, [activeTrendPointIndex, trend.entries, trendSvgRef]);

  const heatmapColsRef = useRef<HTMLDivElement>(null);
  const [weekCount, setWeekCount] = useState(HEATMAP_MIN_WEEKS);
  useLayoutEffect(() => {
    const cols = heatmapColsRef.current;
    if (!cols) return;
    const smallScreen = window.matchMedia("(width <= 700px)");
    const largeScreen = window.matchMedia("(width > 1240px)");
    const updateWeeks = () => {
      const gap = parseFloat(getComputedStyle(cols).columnGap);
      const cellSize = largeScreen.matches ? HEATMAP_DESKTOP_CELL_SIZE : HEATMAP_TABLET_CELL_SIZE;
      const weeks = Math.round((cols.clientWidth + gap) / (cellSize + gap));
      setWeekCount(smallScreen.matches ? HEATMAP_MIN_WEEKS : Math.max(HEATMAP_MIN_WEEKS, weeks));
    };
    updateWeeks();
    const observer = new ResizeObserver(updateWeeks);
    observer.observe(cols);
    smallScreen.addEventListener("change", updateWeeks);
    largeScreen.addEventListener("change", updateWeeks);
    return () => {
      observer.disconnect();
      smallScreen.removeEventListener("change", updateWeeks);
      largeScreen.removeEventListener("change", updateWeeks);
    };
  }, []);

  const practiceSummary = useMemo(() => {
    const days = new Map<string, number>();
    for (const [key, day] of Object.entries(view.days)) if (day.count) days.set(key, day.count);
    return { days, activeDays: days.size, total: view.count, ...summarizePracticeDays(view.days, dailyPractice) };
  }, [dailyPractice, view]);

  const summaryRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const summary = summaryRef.current;
    if (!summary) return;
    let lastWidth = -1;
    function fitSummary() {
      if (!summary) return;
      // Measure the inline layout even when the previous layout was stacked.
      summary.removeAttribute("data-stacked");
      summary.toggleAttribute("data-stacked", summary.scrollWidth > summary.clientWidth);
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === lastWidth) return;
      lastWidth = entry.contentRect.width;
      fitSummary();
    });
    fitSummary();
    observer.observe(summary);
    document.fonts.addEventListener("loadingdone", fitSummary);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fitSummary);
    };
  }, [practiceSummary, locale]);

  function practiceDuration(seconds: number, format: "total" | "day" | "compact") {
    if (format === "day") {
      const minutes = seconds > 0 && seconds < 60 ? "<1" : Math.round(seconds / 60);
      return `${minutes} ${locale === "zh" ? "分钟" : "min"}`;
    }
    return fmtPracticeDuration(seconds, format, en);
  }

  const heatmap = useMemo(() => {
    const { days, practiceSecondsByDate } = practiceSummary;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currentWeekStart = new Date(today);
    currentWeekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const grid = Array.from({ length: weekCount }, (_, colIndex) => {
      const weekStart = new Date(currentWeekStart);
      weekStart.setDate(currentWeekStart.getDate() - (weekCount - 1 - colIndex) * 7);
      return Array.from({ length: 7 }, (_, dayIndex) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + dayIndex);
        const key = getLocalDateKey(date);
        const isFuture = date > today;
        const count = isFuture ? 0 : days.get(key) || 0;
        const practiceSeconds = isFuture ? undefined : practiceSecondsByDate.get(key);
        const heatSeconds = practiceSeconds ?? 0;
        return { date, count, practiceSeconds: practiceSeconds ?? null, heatSeconds, isFuture };
      });
    });
    const todayPracticeSeconds = practiceSecondsByDate.get(getLocalDateKey(today)) ?? 0;
    const monthLabels = grid.map((col, index) => {
      const month = col[0]?.date.getMonth();
      const prevMonth = index > 0 ? grid[index - 1]?.[0]?.date.getMonth() : null;
      if (month == null || (index > 0 && month === prevMonth)) return "";
      if (index === 0 && grid[1][0].date.getMonth() !== month) return "";
      return en ? monthName.format(col[0].date) : `${month + 1}月`;
    });
    return { grid, monthLabels, today, todayPracticeSeconds };
  }, [practiceSummary, en, weekCount]);

  const cfopBreakdown = useMemo(() => {
    const entries: SolveHistoryEntry[] = [];
    for (const entry of cfop?.view === view ? cfop.entries : view.history) {
      if (!Number.isFinite(entry.ms) || !entry.cfop) continue;
      if (!CFOP_OVERVIEW_PHASES.some(({ key }) => typeof entry.cfop?.[key] === "number")) continue;
      entries.push(entry);
      if (entries.length === cfopAverageSize) break;
    }
    if (entries.length < cfopAverageSize) {
      return {
        average: null,
        phaseTimes: CFOP_OVERVIEW_PHASES.map(() => null),
        distribution: null,
        count: entries.length,
      };
    }
    const phaseTimes = CFOP_OVERVIEW_PHASES.map(({ key }) => trimmedMean(
      entries.map((entry) => phaseDuration(entry, key)).filter((value): value is number => value != null),
    ));
    const scores = entries.map((entry) => entry.ms);
    const average = averageOfSolves(scores, cfopAverageSize);
    const fastest = Math.min(...scores);
    const slowest = Math.max(...scores);
    const span = slowest - fastest;
    const positionForScore = (ms: number) => span === 0 ? 50 : (ms - fastest) / span * 100;
    return {
      average,
      phaseTimes,
      distribution: {
        fastest,
        slowest,
        points: scores.map((ms) => ({ ms, position: positionForScore(ms) })),
        averagePosition: average == null ? null : positionForScore(average),
      },
      count: entries.length,
    };
  }, [cfopAverageSize, cfop, view]);

  const selectedSolve = trendCfopTip?.entry;
  const selectedSolveMoves = selectedSolve && selectedSolve.source !== "timer"
    ? trendPointValue(selectedSolve, "moves", "all")
    : null;
  const selectedSolveTps = selectedSolve ? calculateTps(selectedSolveMoves, selectedSolve.ms) : null;
  const cfopPhaseTimes = selectedSolve
    ? CFOP_OVERVIEW_PHASES.map(({ key }) => phaseDuration(selectedSolve, key))
    : cfopBreakdown.phaseTimes;
  const longestCfopPhase = Math.max(1, ...cfopBreakdown.phaseTimes.map((ms) => ms ?? 0), ...cfopPhaseTimes.map((ms) => ms ?? 0));
  const cfopScale = Math.ceil(longestCfopPhase / 2000) * 2000;
  const cfopDistribution = cfopBreakdown.distribution;
  const cfopAveragePosition = cfopDistribution?.averagePosition;
  const cfopAverageText = fmtShort(cfopBreakdown.average);
  const cfopOverviewEmpty = !selectedSolve && !cfopDistribution;

  const todayLocalDate = getLocalDateKey();
  const dailyLevelRows = useMemo(
    () => dailyLevels.toSorted((a, b) => a.completedAt - b.completedAt).reverse(),
    [dailyLevels],
  );
  const { todayDailyLevel, bestDailyLevel, recentSevenDailyAverage } = useMemo(() => {
    const recent = dailyLevelRows.slice(0, 7);
    return {
      todayDailyLevel: dailyLevelRows.find((entry) => entry.localDate === todayLocalDate),
      bestDailyLevel: dailyLevelRows.reduce<number | null>((best, { averageMs }) =>
        best == null ? averageMs : Math.min(best, averageMs), null),
      recentSevenDailyAverage: recent.length ? recent.reduce((sum, entry) => sum + entry.averageMs, 0) / recent.length : null,
    };
  }, [dailyLevelRows, todayLocalDate]);
  const dailyBoardRows = useMemo(() => {
    if (dailyLevelRange === "all") return dailyLevelRows;
    const firstDay = new Date(`${todayLocalDate}T00:00:00`);
    firstDay.setDate(firstDay.getDate() - Number(dailyLevelRange) + 1);
    const firstDate = getLocalDateKey(firstDay);
    return dailyLevelRows.filter((entry) => entry.localDate >= firstDate && entry.localDate <= todayLocalDate);
  }, [dailyLevelRows, dailyLevelRange, todayLocalDate]);
  const selectedDailyLevel = dailyBoardRows.find((entry) => entry.id === selectedDailyLevelId) ?? dailyBoardRows[0];
  const activeDailyLevelId = dailyLevelTip?.entry.id ?? selectedDailyLevel?.id;
  const dailyEntries = useMemo(() => dailyBoardRows.toReversed(), [dailyBoardRows]);
  const { ref: dailyLevelChartRef, size: dailyLevelChartSize } = useChartSize(dailyEntries.length > 0, { width: 720, height: 280 });
  const dailyPlot = useMemo(() => {
    if (!dailyEntries.length) return null;
    let min = dailyEntries[0].averageMs;
    let max = min;
    for (const { averageMs } of dailyEntries) {
      min = Math.min(min, averageMs);
      max = Math.max(max, averageMs);
    }
    const padding = Math.max(120, (max - min) * 0.03);
    const axis = trendAxisScale(Math.max(0, min - padding), max + padding, "time");
    const layout = chartLayout(dailyLevelChartSize, dailyEntries.length, axis, "time", 10);
    const { x, y, plotWidth } = layout;
    return {
      ...layout,
      xTickIndexes: sampledTickIndexes(dailyEntries.length, clampStatsInteger(Math.floor(plotWidth / 122) + 1, 2, 6)),
      spansYears: dailyEntries[0].localDate.slice(0, 4) !== dailyEntries.at(-1)?.localDate.slice(0, 4),
      linePath: createMonotoneCubicPath(dailyEntries.map(({ averageMs }, index) => ({ x: x(index), y: y(averageMs) }))),
    };
  }, [dailyEntries, dailyLevelChartSize]);
  const dailyTipExcluded = dailyLevelTip && getDailyLevelExcludedSolveIndexes(dailyLevelTip.entry.solves);
  const dailyLevelTipEntryId = dailyLevelTip?.entry.id;
  const hoveredDailyLevelId = dailyLevelTip?.followTable ? dailyLevelTipEntryId : undefined;
  useEffect(() => {
    if (hoveredDailyLevelId == null) return;
    const index = dailyBoardRows.findIndex((entry) => entry.id === hoveredDailyLevelId);
    if (index < 0) return;

    const timeout = window.setTimeout(() => {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      revealDailyLevelRow(dailyLevelTableRef.current, index, behavior);
    }, DL_HOVER_SCROLL_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [dailyBoardRows, hoveredDailyLevelId]);

  useEffect(() => {
    if (dailyLevelTipEntryId == null) return;

    function refreshDailyLevelTipPosition(event: Event) {
      if (event.target === dailyLevelTableRef.current?.tBodies[0]) return;
      setDailyLevelTip((current) => {
        if (!current) return current;
        const index = dailyEntries.findIndex((entry) => current.entry.id === entry.id);
        const entry = dailyEntries[index];
        const target = dailyLevelChartRef.current?.querySelector<SVGCircleElement>(`[data-point-index="${index}"]`);
        if (!entry || !target || event.type === "resize") return null;
        const rect = target.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return null;
        return { ...current, entry, ...getChartTipPosition(target, "daily") };
      });
    }

    function dismissOutsideChart(event: PointerEvent) {
      if (!dailyLevelChartRef.current?.contains(event.target as Node)) setDailyLevelTip(null);
    }
    window.addEventListener("pointerdown", dismissOutsideChart, true);
    window.addEventListener("scroll", refreshDailyLevelTipPosition, true);
    window.addEventListener("resize", refreshDailyLevelTipPosition);
    return () => {
      window.removeEventListener("pointerdown", dismissOutsideChart, true);
      window.removeEventListener("scroll", refreshDailyLevelTipPosition, true);
      window.removeEventListener("resize", refreshDailyLevelTipPosition);
    };
  }, [dailyLevelTipEntryId, dailyEntries, dailyLevelChartRef]);

  useLayoutEffect(() => {
    const dialog = dailyHistoryDialogRef.current;
    const trigger = dailyHistoryTriggerRef.current;
    if (!isDailyHistoryOpen || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [isDailyHistoryOpen]);

  function clearTrendHover() {
    setTrendGuideIndex(null);
    setTrendCfopTip(null);
  }

  function selectDailyChartPoint(index: number) {
    const entry = dailyEntries[index];
    if (!entry) return;
    setSelectedDailyLevelId(entry.id);
    revealDailyLevelRow(dailyLevelTableRef.current, dailyBoardRows.length - 1 - index);
  }

  function showHeatmapTip(cell: HeatmapCell, event: ReactPointerEvent<HTMLDivElement>) {
    const dateLabel = getLocalDateKey(cell.date);
    const idealLeft = event.clientX + 12;
    const idealTop = event.clientY + 12;
    setHeatmapTip({
      count: cell.count,
      practiceSeconds: cell.practiceSeconds,
      dateLabel,
      left: Math.min(window.innerWidth - HEATMAP_TIP_WIDTH - HEATMAP_TIP_MARGIN, Math.max(HEATMAP_TIP_MARGIN, idealLeft)),
      top: Math.min(window.innerHeight - 116 - HEATMAP_TIP_MARGIN, Math.max(HEATMAP_TIP_MARGIN, idealTop)),
    });
  }

  const renderTrendChart = () => {
    if (!source) return <div className="chart-empty" aria-busy={failedView !== view}>{failedView === view ? (locale === "zh" ? "读取失败" : "Unable to load results") : "…"}</div>;
    if (!trendPlot) return <div className="chart-empty">{en ? labels.empty : trendPhaseFilter === "all" ? (trendMetric === "moves" ? t("暂无步数数据") : t("无数据")) : t(`暂无${trendSubjectName}数据`)}</div>;

    const { width, height } = trendChartSize;
    const { points, stableScore, best } = trend;
    const axisTitle = trendMetric === "time" ? `${trendMetricName} (s)` : trendMetricName;
    const { axis, yLabels, padLeft, padTop, plotRight, plotBottom, plotWidth, plotHeight,
      x, y, xTickIndexes, stableScorePath, pbIndex } = trendPlot;
    const guideIndex = trendGuideIndex == null ? -1 : Math.min(points.length - 1, Math.max(0, trendGuideIndex));
    const guideAtRight = x(guideIndex) > width / 2;
    const pbAtRight = x(pbIndex) > width / 2;

    function focusPoint(start: number, step: number) {
      for (let i = start; i >= 0 && i < points.length; i += step) {
        const value = points[i];
        if (value != null && value >= axis.min && value <= axis.max) {
          showTrendPoint(i);
          return;
        }
      }
    }

    const selected = activeTrendPointIndex ?? 0;
    return (
      <svg
        ref={trendSvgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="trend-svg"
        role="slider"
        tabIndex={0}
        aria-label={en ? `Trend for ${trendSubjectName}` : `${trendSubjectName}趋势图`}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={selected + 1}
        aria-valuetext={en
          ? `Solve ${selected + 1}, ${trendSubjectName} ${t(fmtTrendValue(points[selected], trendMetric))}`
          : `第 ${selected + 1} 次${trendSubjectName} ${fmtTrendValue(points[selected], trendMetric)}`}
        onFocus={event => { if (event.currentTarget.matches(":focus-visible")) focusPoint(0, 1); }}
        onBlur={clearTrendHover}
        onKeyDown={event => {
          switch (event.key) {
            case "Home": focusPoint(0, 1); break;
            case "End": focusPoint(points.length - 1, -1); break;
            case "ArrowUp": case "ArrowRight": focusPoint(selected + 1, 1); break;
            case "ArrowDown": case "ArrowLeft": focusPoint(selected - 1, -1); break;
            case "Escape": clearTrendHover(); break;
            default: return;
          }
          event.preventDefault();
        }}
        onContextMenu={event => {
          if ((event.nativeEvent as PointerEvent).pointerType !== "mouse") event.preventDefault();
        }}
        onPointerMove={event => { if (event.pointerType !== "touch") inspectTrend(event.clientX, event.clientY); }}
        onPointerLeave={event => { if (event.pointerType !== "touch") clearTrendHover(); }}
      >
        <defs>
          <clipPath id="trendPlotClip">
            <rect x={padLeft - 9} y={padTop} width={plotWidth + 18} height={plotHeight} />
          </clipPath>
        </defs>
        <text className="trend-axis-title" x="0" y="15">{axisTitle}</text>
        {axis.ticks.map((tick, index) => {
          const tickY = y(tick);
          return (
            <g key={tick}>
              {tickY < plotBottom - 0.5 && (
                <line className="trend-grid-line" x1={padLeft} x2={plotRight} y1={tickY} y2={tickY} />
              )}
              <text className="trend-axis-label metric-value" x={padLeft - 9} y={tickY} textAnchor="end" dominantBaseline="middle">
                {yLabels[index]}
              </text>
            </g>
          );
        })}
        {xTickIndexes.map((index) => (
          <text
            key={index}
            className="trend-axis-label"
            x={x(index)}
            y={height - 4}
            textAnchor={points.length === 1 ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
          >
            #{index + 1}
          </text>
        ))}
        <g clipPath="url(#trendPlotClip)">
          <TrendScatter points={points} plot={trendPlot} width={width} height={height} />
          {pbIndex >= 0 && best != null && <circle className="trend-pb-point" cx={x(pbIndex)} cy={y(best)} r="3" />}
          {activeTrendPointIndex != null && points[activeTrendPointIndex] != null && (
            <circle className="trend-active-ring" cx={x(activeTrendPointIndex)} cy={y(points[activeTrendPointIndex])} r="5" />
          )}
          {stableScorePath && <path className="trend-result-line" d={stableScorePath} />}
        </g>
        {guideIndex >= 0 && (
          <>
            <line className="trend-snap-line" x1={x(guideIndex)} x2={x(guideIndex)} y1={padTop} y2={plotBottom} />
            <text
              className="trend-guide-label"
              x={x(guideIndex) + (guideAtRight ? -6 : 6)}
              y={padTop + 12}
              textAnchor={guideAtRight ? "end" : "start"}
            >
              <MetricText as="tspan">{`${trendGuideLabel} ${t(fmtTrendValue(stableScore[guideIndex] ?? null, trendMetric))}`}</MetricText>
            </text>
          </>
        )}
        {pbIndex >= 0 && best != null && (
          <text
            className="trend-pb-label"
            x={x(pbIndex) + (pbAtRight ? -8 : 8)}
            y={y(best) + (y(best) < padTop + 16 ? 14 : -7)}
            textAnchor={pbAtRight ? "end" : "start"}
          >
            PB <MetricText as="tspan">{t(fmtTrendValue(best, trendMetric))}</MetricText>
          </text>
        )}
      </svg>
    );
  };

  const renderDailyLevelChart = () => {
    if (!dailyPlot) return <div className="chart-empty">{t("暂无每日测试数据")}</div>;
    const entries = dailyEntries;
    const { width, height } = dailyLevelChartSize;
    const { axis, yLabels, padLeft, padTop, plotRight, plotBottom,
      x, y, xTickIndexes, linePath, spansYears, pointIndex } = dailyPlot;
    const hoverIndex = dailyLevelTip ? entries.findIndex((entry) => entry.id === dailyLevelTip.entry.id) : -1;

    function handleDailyPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const svg = event.currentTarget;
      const index = pointIndex(svg, event.clientX);
      const entry = entries[index];
      const followTable = event.pointerType === "mouse" && event.buttons === 0;
      if (entry.id === dailyLevelTipEntryId && followTable === Boolean(dailyLevelTip?.followTable)) return;
      const point = svg.querySelector<SVGCircleElement>(`[data-point-index="${index}"]`);
      if (point) setDailyLevelTip({ entry, followTable, ...getChartTipPosition(point, "daily") });
    }

    return (
      <svg
        ref={dailyLevelChartRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="daily-level-svg"
        role="img"
        aria-label={t("每日能力水平变化趋势")}
        onPointerMove={handleDailyPointerMove}
        onPointerLeave={() => setDailyLevelTip(null)}
        onMouseLeave={() => setDailyLevelTip(null)}
      >
        {axis.ticks.map((tick, index) => (
          <g key={tick}>
            <line className="trend-grid-line" x1={padLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} />
            <text className="trend-axis-label metric-value" x={padLeft - 9} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {yLabels[index]}
            </text>
          </g>
        ))}
        {xTickIndexes.map((index) => (
          <text
            key={entries[index].id}
            className="trend-axis-label"
            x={x(index)}
            y={height - 4}
            textAnchor={entries.length === 1 ? "middle" : index === 0 ? "start" : index === entries.length - 1 ? "end" : "middle"}
          >
            {entries[index].localDate.slice(spansYears ? 2 : 5).replaceAll("-", "/")}
          </text>
        ))}
        <path className="trend-result-line" d={linePath} />
        {hoverIndex >= 0 && (
          <line className="dl-snap-line" x1={x(hoverIndex)} x2={x(hoverIndex)} y1={padTop} y2={plotBottom} />
        )}
        {entries.map((entry, index) => {
          const isBest = entry.averageMs === bestDailyLevel;
          const isActive = entry.id === activeDailyLevelId;
          const cx = x(index);
          const cy = y(entry.averageMs);
          return (
            <g key={entry.id}>
              {isActive ? (
                <circle className={`dl-selected-point${isBest ? " is-best" : ""}`} cx={cx} cy={cy} r={isBest ? 4.8 : 4} />
              ) : isBest ? (
                <>
                  <circle className="dl-best-point" cx={cx} cy={cy} r="4.8" />
                  <circle className="dl-best-core" cx={cx} cy={cy} r="1.8" />
                </>
              ) : (
                <circle className="dl-point" cx={cx} cy={cy} r="2.8" />
              )}
              <circle
                className="daily-level-hit-point"
                data-point-index={index}
                cx={cx}
                cy={cy}
                r="9"
                fill="transparent"
                tabIndex={0}
                aria-label={`${entry.localDate} ${fmtShort(entry.averageMs)}`}
                onClick={(event) => {
                  const svg = event.currentTarget.ownerSVGElement;
                  if (svg) selectDailyChartPoint(pointIndex(svg, event.clientX));
                }}
                onFocus={(event) => setDailyLevelTip({ entry, ...getChartTipPosition(event.currentTarget, "daily") })}
                onBlur={() => setDailyLevelTip(null)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectDailyChartPoint(index);
                  }
                }}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  function renderTrendDropdown<T extends string>({
    id,
    label,
    value,
    options,
    onSelect,
  }: {
    id: "metric" | "phase" | "range" | "dailyRange";
    label: string;
    value: T;
    options: Array<{ key: T; label: string }>;
    onSelect: (value: T) => void;
  }) {
    const open = openTrendDropdown === id;
    const activeOption = options.find((option) => option.key === value) ?? options[0];

    return (
      <div
        className={`trend-dropdown${open ? " open" : ""}`}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setOpenTrendDropdown(id);
        }}
        onPointerLeave={(event) => {
          // Touch also fires pointerleave on release, before the option's click.
          if (event.pointerType === "mouse") setOpenTrendDropdown((current) => (current === id ? null : current));
        }}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) setOpenTrendDropdown(id);
        }}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          if (!nextTarget || event.currentTarget.contains(nextTarget)) return;
          setOpenTrendDropdown((current) => (current === id ? null : current));
        }}
      >
        <button
          type="button"
          className="trend-dropdown-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={label}
          onClick={(event) => {
            const touch = "pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "touch";
            setOpenTrendDropdown(touch && open ? null : id);
          }}
        >
          <span>{t(activeOption.label)}</span>
          <i aria-hidden="true"></i>
        </button>
        <div ref={open ? trendMenuRef : null} className="trend-dropdown-menu" role="menu" aria-label={label} inert={!open}>
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`trend-dropdown-item${option.key === value ? " active" : ""}`}
              role="menuitem"
              onClick={() => {
                onSelect(option.key);
                setOpenTrendDropdown(null);
                if (id === "dailyRange") setDailyLevelTip(null);
                else clearTrendHover();
              }}
            >
              {t(option.label)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
      <main className="st-main">
        <section className="st-activity-row">
          <dl className="st-records">
            {[
              { key: "pb", label: t("最佳 · PB"), value: records.pb },
              { key: "ao5", label: `${ao}5`, value: records.ao5, hint: t("最近 5 次去掉首尾") },
              { key: "stable", label: t("稳定成绩"), value: records.stableScore, hint: stableScoreMeta },
              { key: "ao100", label: `${ao}100`, value: records.ao100, hint: t("最近 100 次去掉 10 次") },
            ].map(({ key, label, value, hint }) => (
              <div key={key} className={`st-record${key === "pb" ? " st-record-pb" : ""}`}>
                <dt className="st-record-label">
                  {hint ? (
                    <span className="st-record-help" tabIndex={0} aria-describedby={`st-record-hint-${key}`}>
                      {label}
                      <span className="st-record-hint" role="tooltip" id={`st-record-hint-${key}`}>{hint}</span>
                    </span>
                  ) : label}
                </dt>
                <dd className="st-record-value">
                  {fmtStatsTime(value)}
                  {value != null && Number.isFinite(value) && value < 60000 && <span className="st-record-unit">s</span>}
                </dd>
              </div>
            ))}
          </dl>
          <div
            className="st-card st-daily-level ui-info-panel"
            onPointerLeave={() => setDailyLevelTip(null)}
            onMouseLeave={() => setDailyLevelTip(null)}
          >
            <div className="ui-section-head st-daily-level-head">
              <div className="ui-section-title-line">
                <div className="ui-section-title">{t("每日能力水平")}</div>
                <div className="ui-section-kicker">DAILY LEVEL</div>
              </div>
              <div className="dl-head-controls">
                <dl className="dl-head-summary">
                  {[
                    ...(todayDailyLevel ? [{ label: "今日成绩", value: todayDailyLevel.averageMs, today: true }] : []),
                    { label: "近 7 次平均", value: recentSevenDailyAverage },
                    { label: "历史最佳", value: bestDailyLevel },
                  ].map(({ label, value, today }) => (
                    <div key={label} className="dl-head-metric" data-today={today}>
                      <dt className="st-record-label">{t(label)}</dt>
                      <dd className="st-record-value">
                        {fmtStatsTime(value)}
                        {value != null && Number.isFinite(value) && value < 60000 && <span className="st-record-unit">s</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="dl-head-actions">
                  {!todayDailyLevel && (
                    <Link className="ui-setting-action ui-setting-action-primary dl-start-link" href={localizedPath("/practice", locale)}>
                      {t("开始今日测试")}
                    </Link>
                  )}
                  <button
                    type="button"
                    className="ui-setting-action dl-history-open"
                    aria-haspopup="dialog"
                    ref={dailyHistoryTriggerRef}
                    aria-expanded={isDailyHistoryOpen}
                    onClick={() => { setDailyLevelTip(null); setIsDailyHistoryOpen(true); }}
                  >
                    {t("查看全部成绩")}
                  </button>
                </div>
              </div>
            </div>
            {dailyLevels.length === 0 ? (
              <div className="dl-empty">{t("暂无每日测试数据")}</div>
            ) : (
              <div className="daily-level-board">
                <div className="dl-chart-column">
                  <div className="dl-chart-toolbar">
                    <span className="dl-axis-unit">{t("用时")} (s)</span>
                    {renderTrendDropdown({
                      id: "dailyRange",
                      label: t("每日能力水平显示范围"),
                      value: dailyLevelRange,
                      options: DAILY_LEVEL_RANGE_OPTIONS,
                      onSelect: (range) => {
                        if (range === dailyLevelRange) return;
                        setDailyLevelRange(range);
                        setSelectedDailyLevelId(null);
                        setDailyLevelTip(null);
                      },
                    })}
                  </div>
                  <div className="dl-chart">{renderDailyLevelChart()}</div>
                </div>
                <div className="dl-score-panel">
                  <table className="dl-score-table" ref={dailyLevelTableRef} role="table" aria-label={t("每日成绩")}>
                    <thead role="rowgroup">
                      <tr role="row">
                        <th scope="col" role="columnheader">{t("日期")}</th>
                        <th scope="col" role="columnheader">{t("用时")}</th>
                      </tr>
                    </thead>
                    <tbody key={dailyLevelRange} className="dl-score-scroll" tabIndex={0} role="rowgroup">
                      {dailyBoardRows.map((entry) => (
                        <tr
                          key={entry.id}
                          role="row"
                          className={entry.id === activeDailyLevelId ? "active" : undefined}
                          onClick={() => {
                            setSelectedDailyLevelId(entry.id);
                            setDailyLevelTip(null);
                          }}
                        >
                          <td role="cell">
                            <button
                              className="dl-score-select"
                              type="button"
                              aria-label={`${entry.localDate} ${fmtShort(entry.averageMs)}`}
                              aria-pressed={entry.id === selectedDailyLevel?.id}
                            >
                              <time dateTime={entry.localDate}>
                                {entry.localDate.startsWith(todayLocalDate.slice(0, 4))
                                  ? entry.localDate.slice(5).replace("-", "/")
                                  : entry.localDate}
                              </time>
                            </button>
                          </td>
                          <td className="dl-score-time" role="cell">{fmtShort(entry.averageMs)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {dailyLevelTip && dailyTipExcluded && createPortal(
              <div
                className={`stats-dl-floating-tip tip-${dailyLevelTip.placement}`}
                role="tooltip"
                style={{
                  left: dailyLevelTip.left,
                  top: dailyLevelTip.top,
                  "--tip-arrow-left": `${dailyLevelTip.arrowLeft}px`,
                } as CSSProperties}
              >
                <div className="dl-tip-head">
                  <span>{dailyLevelTip.entry.localDate}</span>
                  <em>{t("每日测试")}</em>
                </div>
                <div className="dl-tip-solves">
                  {dailyLevelTip.entry.solves.map((solve, i) => (
                    <div key={i} className={`dl-tip-row${dailyTipExcluded.has(i) ? " excluded" : ""}`}>
                      <span>{i + 1}</span>
                      <b>{fmtShort(solve.ms)}</b>
                      <em><MetricText>{t(fmtMoveCount(solve.moves))}</MetricText></em>
                    </div>
                  ))}
                </div>
                <div className="dl-tip-avg">
                  <span>{ao}5</span>
                  <b>{fmtShort(dailyLevelTip.entry.averageMs)}</b>
                  <em><MetricText>{t(fmtMoveCount(averageDailyLevelMoves(dailyLevelTip.entry, dailyTipExcluded)))}</MetricText></em>
                </div>
              </div>,
              document.body,
            )}
            {isDailyHistoryOpen && createPortal(
              <dialog ref={dailyHistoryDialogRef} className="dl-history-backdrop" aria-labelledby="daily-history-title"
                onCancel={() => setIsDailyHistoryOpen(false)}
                onKeyDown={(event) => {
                  if (event.key !== "Tab") return;
                  const stops = event.currentTarget.querySelectorAll<HTMLElement>("button, [tabindex='0']");
                  const first = stops[0];
                  const last = stops[stops.length - 1];
                  if (event.target !== (event.shiftKey ? first : last)) return;
                  event.preventDefault();
                  (event.shiftKey ? last : first).focus();
                }}
                onClick={(event) => { if (event.target === event.currentTarget) setIsDailyHistoryOpen(false); }}
              >
                <section className="dl-history-dialog ui-info-panel">
                  <div className="dl-history-dialog-head">
                    <div>
                      <div className="ui-section-title-line">
                        <h2 className="ui-section-title" id="daily-history-title">{t("全部每日成绩")}</h2>
                        <div className="ui-section-kicker">DAILY LEVEL</div>
                      </div>
                      <p><span className="metric-value">{dailyLevelRows.length}</span> {en && dailyLevelRows.length === 1 ? "test day" : t("天测试")}</p>
                    </div>
                    <button
                      autoFocus
                      type="button"
                      className="dl-history-close"
                      aria-label={t("关闭")}
                      onClick={() => setIsDailyHistoryOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  {dailyLevelRows.length === 0 ? (
                    <div className="dl-history-empty">{t("暂无每日测试数据")}</div>
                  ) : (
                    <div className="dl-history-table-wrap" tabIndex={0} role="region" aria-labelledby="daily-history-title">
                      <table className="dl-history-table">
                        <thead>
                          <tr>
                            <th>{t("日期")}</th>
                            <th>{t("每日成绩")}</th>
                            <th>{t("五次复原")}</th>
                            <th>{t("平均步数")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dailyLevelRows.map((entry) => {
                            const excluded = getDailyLevelExcludedSolveIndexes(entry.solves);
                            return (
                              <tr key={entry.id}>
                                <td className="dl-history-date">{entry.localDate}</td>
                                <td className="dl-history-score">{fmtShort(entry.averageMs)}</td>
                                <td>
                                  <div className="dl-history-solves">
                                    {entry.solves.map((solve, index) => (
                                      <span key={`${entry.id}-${index}`} className={excluded.has(index) ? "excluded" : ""}>
                                        <em>{index + 1}</em>
                                        {fmtShort(solve.ms)}
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="dl-history-moves"><MetricText>{t(fmtMoveCount(averageDailyLevelMoves(entry, excluded)))}</MetricText></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </dialog>,
              document.body,
            )}
          </div>
        </section>

        <section className="st-heatmap-row">
          <div className="st-card st-heatmap ui-info-panel">
            <div className="ui-section-head st-card-head">
              <div className="ui-section-title-line">
                <div className="ui-section-title">{t("练习热力图")}</div>
                <div className="ui-section-kicker">ACTIVITY</div>
              </div>
              <div ref={summaryRef} className="st-heat-summary" aria-label={t("全部历史练习摘要")}>
                <span>{t("活跃天数")}{" "}<b className="metric-value">{practiceSummary.activeDays}</b></span>
                <span>{t("练习次数")}{" "}<b className="metric-value">{practiceSummary.total}</b></span>
                <span>{t("训练总时长")}{" "}<b><MetricText>{practiceDuration(practiceSummary.totalPracticeSeconds, "total")}</MetricText></b></span>
              </div>
            </div>
            <div className="hm-panel">
              <div className="hm-panel-top">
                <div className="hm-focus">
                  <span className="hm-focus-k">
                    {t("今日")}
                    <span className="hm-focus-v">{en ? monthDay.format(heatmap.today) : `${heatmap.today.getMonth() + 1}/${heatmap.today.getDate()}`}</span>
                  </span>
                  <span className="hm-focus-k">
                    {t("今日练习时长")}
                    <span className="hm-focus-v"><MetricText>{practiceDuration(heatmap.todayPracticeSeconds, "compact")}</MetricText></span>
                  </span>
                </div>
                <div className="st-legend hm-legend" aria-label={t("热力图颜色图例")}>
                  <span>{t("少")}</span>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span key={level} className="hm-cell" data-level={level}></span>
                  ))}
                  <span>{t("多")}</span>
                </div>
              </div>
              <div className="hm-scroll">
                <div className="hm-month-row" aria-hidden="true">
                  <div></div>
                  <div className="hm-month-labels">
                    {heatmap.monthLabels.map((month, index) => (
                      <span key={`${month}-${index}`}>{month}</span>
                    ))}
                  </div>
                </div>
                <div className="hm-grid" role="img" aria-label={t("最近 {weeks} 周每天练习热力图").replace("{weeks}", String(weekCount))}>
                  <div className="hm-day-labels">
                    {[t("一"), t("二"), t("三"), t("四"), t("五"), t("六"), t("日")].map((day) => (
                      <div key={day} className="hm-dl">{day}</div>
                    ))}
                  </div>
                  <div className="hm-cols" ref={heatmapColsRef}>
                    {heatmap.grid.map((col) => (
                      <div key={col[0].date.getTime()} className="hm-col">
                        {col.map((cell, dayIndex) => {
                          const intensity = Math.min(1, cell.heatSeconds / HEATMAP_FULL_SECONDS);
                          const level = cell.heatSeconds <= 0 ? 0 : Math.ceil(intensity * 4);
                          return (
                            <div
                              key={dayIndex}
                              className={`hm-cell${cell.isFuture ? " hm-cell-future" : ""}`}
                              data-level={level}
                              aria-label={en
                                ? `${monthDay.format(cell.date)}, ${cell.isFuture ? "future date" : englishCount(cell.count, "solve")}`
                                : cell.isFuture
                                ? t(`${cell.date.getMonth() + 1}月${cell.date.getDate()}日，未来日期`)
                                : t(`${cell.date.getMonth() + 1}月${cell.date.getDate()}日，${cell.count} 次练习`)}
                              onPointerEnter={cell.isFuture ? undefined : (event) => showHeatmapTip(cell, event)}
                              onPointerMove={cell.isFuture ? undefined : (event) => showHeatmapTip(cell, event)}
                              onPointerLeave={() => setHeatmapTip(null)}
                            ></div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
          {heatmapTip && createPortal((
            <div className="stats-heatmap-tip" role="tooltip" style={{ left: heatmapTip.left, top: heatmapTip.top }}>
              <time>{heatmapTip.dateLabel}</time>
              <span>{t("练习时长")}</span>
              <span className="hm-tip-duration">
                {heatmapTip.practiceSeconds == null && heatmapTip.count > 0 ? "—" : (
                  <MetricText>{practiceDuration(heatmapTip.practiceSeconds ?? 0, "day")}</MetricText>
                )}
              </span>
              <span>{t("练习次数")}</span>
              <span>{heatmapTip.count}{locale === "zh" && " 次"}</span>
            </div>
          ), document.body)}
        </section>

        <section className="st-row-2">
          <div
            className="st-card st-trend ui-info-panel"
            onPointerLeave={clearTrendHover}
            onMouseLeave={clearTrendHover}
          >
            <div className="ui-section-head st-card-head st-trend-head">
              <div className="trend-heading">
                <div className="ui-section-title-line">
                  <div className="ui-section-title">{t("成绩趋势")}</div>
                  <div className="ui-section-kicker">TREND</div>
                </div>
                <div className="st-legend trend-legend">
                  <span><span className="trend-legend-point" aria-hidden="true" />{t("单次")}</span>
                  <span><span className="trend-legend-line" aria-hidden="true" />{trendLineLabel}</span>
                </div>
              </div>
              <div className="trend-control-rail">
                {renderTrendDropdown({
                  id: "range",
                  label: t("成绩趋势显示范围"),
                  value: effectiveTrendRange,
                  options: trendRangeOptions,
                  onSelect: setTrendRange,
                })}
                {renderTrendDropdown({
                  id: "metric",
                  label: t("成绩趋势数据类型"),
                  value: trendMetric,
                  options: TREND_METRIC_FILTERS,
                  onSelect: setTrendMetric,
                })}
                {renderTrendDropdown({
                  id: "phase",
                  label: t("成绩趋势阶段"),
                  value: trendPhaseFilter,
                  options: TREND_PHASE_FILTERS.map((phase) => ({
                    key: phase.key,
                    label: TREND_PHASE_DROPDOWN_LABELS[phase.key],
                  })),
                  onSelect: setTrendPhaseFilter,
                })}
              </div>
            </div>

            <div className="trend-chart-shell">
              <div className="st-chart">{renderTrendChart()}</div>
            </div>
            {trendCfopTip && createPortal((
              <div
                className={`stats-cfop-floating-tip tip-${trendCfopTip.placement}`}
                role="tooltip"
                style={{
                  left: trendCfopTip.left,
                  top: trendCfopTip.top,
                  "--tip-arrow-left": `${trendCfopTip.arrowLeft}px`,
                } as CSSProperties}
              >
                <div className="hcf-head">
                  <span>#{String(trendCfopTip.pointNumber).padStart(3, "0")}</span>
                  <b>{fmtSolveDate(trendCfopTip.entry.ts)}</b>
                </div>
                <SolveRecordDetails entry={trendCfopTip.entry} />
              </div>
            ), document.body)}
          </div>

          <div className="st-card st-cfop ui-info-panel">
            <div className="ui-section-head st-card-head">
              <div className="ui-section-title-line">
                <div className="ui-section-title">{t("近期成绩概览")}</div>
                <div className="ui-section-kicker">PERFORMANCE</div>
              </div>
              {trendCfopTip ? (
                <div className="cfop-point-badge" aria-label={en ? `Solve #${trendCfopTip.pointNumber}` : `当前练习编号 ${trendCfopTip.pointNumber}`}>
                  #{String(trendCfopTip.pointNumber).padStart(3, "0")}
                </div>
              ) : (
                <div className="cfop-average-switch" role="group" aria-label={t("CFOP 平均样本")}>
                  {CFOP_AVERAGE_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`cfop-average-btn${cfopAverageSize === size ? " active" : ""}`}
                      aria-pressed={cfopAverageSize === size}
                      onClick={() => setCfopAverageSize(size)}
                    >
                      {ao}{size}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="cfop-overview">
              <div className="cfop-overview-details" aria-hidden={cfopOverviewEmpty || undefined}>
                <div className="cfop-overview-primary">
                  <span>{t(selectedSolve ? "单次成绩" : "近期平均")}</span>
                  <b>{fmtShort(selectedSolve?.ms ?? cfopBreakdown.average)}</b>
                </div>

                {selectedSolve ? (
                  selectedSolveMoves != null ? (
                    <dl className="cfop-single-metrics">
                      <div>
                        <dt>{t("步数")}</dt>
                        <dd>{selectedSolveMoves} <span>{en && selectedSolveMoves === 1 ? "move" : t("步")}</span></dd>
                      </div>
                      <div>
                        <dt>TPS</dt>
                        <dd>{formatTps(selectedSolveTps)}</dd>
                      </div>
                    </dl>
                  ) : (
                    <time className="cfop-single-date">
                      {fmtSolveDate(selectedSolve.ts)} {new Date(selectedSolve.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}
                    </time>
                  )
                ) : (
                  <div className="cfop-range">
                    <div className="cfop-range-limit">
                      <span>{t("最快")}</span>
                      <b>{fmtShort(cfopDistribution?.fastest ?? null)}</b>
                    </div>
                    <div
                      className="cfop-range-track"
                      role="img"
                      aria-label={`${t("近期成绩区间")}. ${t("近期平均")} ${cfopAverageText}`}
                      style={{ "--cfop-average-position": `${cfopAveragePosition ?? 50}%` } as CSSProperties}
                    >
                      {cfopDistribution?.points.map(({ ms, position }, index) => (
                        <span
                          key={index}
                          className="cfop-range-point"
                          style={{ left: `${position}%` }}
                          data-tooltip={fmtShort(ms)}
                        />
                      ))}
                      {cfopAveragePosition != null && (
                        <>
                          <span className="cfop-range-average-tick" aria-hidden="true" />
                          <span className="cfop-range-average-value">{cfopAverageText}</span>
                        </>
                      )}
                    </div>
                    <div className="cfop-range-limit">
                      <span>{t("最慢")}</span>
                      <b>{fmtShort(cfopDistribution?.slowest ?? null)}</b>
                    </div>
                  </div>
                )}

                <div className="cfop-phases">
                  <strong>{t("CFOP 阶段用时")}</strong>
                  <dl className="cfop-phase-list">
                    {CFOP_OVERVIEW_PHASES.map(({ key, name }, index) => {
                      const ms = cfopPhaseTimes[index];
                      return (
                        <div key={key} className="cfop-phase-row">
                          <dt>{name}</dt>
                          <dd>
                            <span className="cfop-phase-bar" aria-hidden="true" style={{ width: `${(ms ?? 0) / cfopScale * 100}%`, backgroundColor: CFOP_PHASE_COLORS[key] }} />
                            <b>{fmtShort(ms)}</b>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>
              {cfopOverviewEmpty && (
                <div className="chart-empty">
                  {cfopBreakdown.count === 0
                    ? t("无数据")
                    : <span><MetricText>{en ? `${cfopBreakdown.count} of ${cfopAverageSize} solves with CFOP splits` : `已有 ${cfopBreakdown.count}/${cfopAverageSize} 次包含 CFOP 阶段数据的成绩。`}</MetricText></span>}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
  );
}
