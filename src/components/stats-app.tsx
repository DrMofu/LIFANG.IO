"use client";
import { MetricText } from "@/components/ui/metric-text";
import { phaseMetricDelta } from "@/lib/records/phase-metrics";
import { useLanguage } from "@/components/i18n/language-provider";
import { SolveRecordDetails,SOLVE_RECORD_TIP_HEIGHT as TREND_TIP_HEIGHT,SOLVE_RECORD_TIP_WIDTH as TREND_TIP_WIDTH } from "@/components/records/solve-record-details";
import { LocalDataPage } from "@/components/shell/app-shell";
import {
loadAverageTimeSettings,
type AverageTimeSettings,
} from "@/lib/records/average-time";
import {
getDailyLevelExcludedSolveIndexes,
getDailyTestDateKey,
loadDailyLevels,
loadDailyPracticeSecondsWithPendingSession,
loadSolveHistory,
MISSING_HISTORY_VALUE,
subscribeStatisticsArchiveChange,
type DailyLevelEntry,
type DailyPracticeEntry,
type SolveHistoryEntry
} from "@/lib/records/solve-history";
import { calculatePhaseTps,calculateTps,formatTps } from "@/lib/records/tps";
import { fmtShort } from "@/lib/utils/format";
import Link from "next/link";
import { localizedPath } from "@/lib/i18n/i18n";
import { useEffect,useMemo,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";

type CfopPhaseKey = "cross" | "f2l" | "oll" | "pll";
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
  { key: "cross", name: "Cross", color: "#F2C744" },
  { key: "f2l", name: "F2L", color: "#1F6B3A" },
  { key: "oll", name: "OLL", color: "#1F4FB6" },
  { key: "pll", name: "PLL", color: "#C9352A" },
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
  pointKey: string;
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

type DailyLevelSummary = {
  rows: DailyLevelEntry[];
  today: DailyLevelEntry | null;
  bestEntry: DailyLevelEntry | null;
  trend: {
    entries: DailyLevelEntry[];
    points: number[];
    min: number;
    max: number;
  };
};

const TREND_TIP_GAP = 12;
const TREND_TIP_MARGIN = 14;
const TREND_INITIAL_SIZE = { width: 800, height: 294 };
const HEATMAP_TIP_WIDTH = 178;
const HEATMAP_TIP_MARGIN = 12;
const HEATMAP_FULL_SECONDS = 60 * 60;
const HEATMAP_ESTIMATED_SECONDS_PER_SOLVE = 2 * 60;
const HEATMAP_WEEK_COUNT = 16;
const DL_TIP_WIDTH = 204;
const DL_TIP_HEIGHT = 210;
const DL_TIP_GAP = 12;
const DL_TIP_MARGIN = 14;
const DL_HOVER_SCROLL_DELAY_MS = 120;
const TREND_DOMAIN_MIN_POINTS = 40;
const TREND_DOMAIN_LOWER_QUANTILE = 0;
const TREND_DOMAIN_UPPER_QUANTILE = 0.99;
const TREND_RANGE_PADDING_RATIO = 0.01;
const TREND_MIN_PADDING: Record<TrendMetric, number> = {
  time: 80,
  moves: 2,
  tps: 0.2,
};

function getTrendTipPosition(point: SVGCircleElement): Pick<TrendCfopTip, "left" | "top" | "arrowLeft" | "placement"> {
  const rect = point.getBoundingClientRect();
  const anchorX = rect.left + rect.width / 2;
  const anchorY = rect.top + rect.height / 2;
  const chartRight = point.closest(".st-trend")?.getBoundingClientRect().right ?? window.innerWidth;
  const maxLeft = Math.min(chartRight, window.innerWidth) - TREND_TIP_WIDTH - TREND_TIP_MARGIN;
  const left = Math.max(TREND_TIP_MARGIN, Math.min(maxLeft, anchorX - TREND_TIP_WIDTH / 2));
  const arrowLeft = Math.min(TREND_TIP_WIDTH - 22, Math.max(22, anchorX - left));
  const maxTop = window.innerHeight - TREND_TIP_HEIGHT - TREND_TIP_MARGIN;
  const placement = anchorY > TREND_TIP_HEIGHT + TREND_TIP_GAP + TREND_TIP_MARGIN ? "above" : "below";
  const idealTop = placement === "above"
    ? anchorY - TREND_TIP_HEIGHT - TREND_TIP_GAP
    : anchorY + TREND_TIP_GAP;
  const top = Math.min(maxTop, Math.max(TREND_TIP_MARGIN, idealTop));
  return { left, top, arrowLeft, placement };
}

function getDailyLevelTipPosition(point: SVGCircleElement): Omit<DailyLevelTip, "entry"> {
  const rect = point.getBoundingClientRect();
  const anchorX = rect.left + rect.width / 2;
  const anchorY = rect.top + rect.height / 2;
  const chartRight = point.closest(".dl-chart-column")?.getBoundingClientRect().right ?? window.innerWidth;
  const maxLeft = Math.min(chartRight, window.innerWidth) - DL_TIP_WIDTH - DL_TIP_MARGIN;
  const left = Math.max(DL_TIP_MARGIN, Math.min(maxLeft, anchorX - DL_TIP_WIDTH / 2));
  const maxTop = window.innerHeight - DL_TIP_HEIGHT - DL_TIP_MARGIN;
  const placement = anchorY > DL_TIP_HEIGHT + DL_TIP_GAP + DL_TIP_MARGIN ? "above" : "below";
  const idealTop = placement === "above"
    ? anchorY - DL_TIP_HEIGHT - DL_TIP_GAP
    : anchorY + DL_TIP_GAP;
  const top = Math.min(maxTop, Math.max(DL_TIP_MARGIN, idealTop));
  const arrowLeft = Math.min(DL_TIP_WIDTH - 22, Math.max(22, anchorX - left));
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

function fmtSolveDate(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fmtPracticeMinutes(seconds: number) {
  if (seconds <= 0) return "0 分钟";
  if (seconds < 60) return "< 1 分钟";
  return `${Math.round(seconds / 60)} 分钟`;
}

function fmtPracticeMinutesCompact(seconds: number) {
  if (seconds <= 0) return "0分钟";
  if (seconds < 60) return "<1分钟";
  return `${Math.round(seconds / 60)}分钟`;
}

function fmtPracticeDuration(seconds: number) {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}小时${minutes}分钟`;
}

function averageDailyLevelMoves(entry: DailyLevelEntry) {
  const excluded = getDailyLevelExcludedSolveIndexes(entry.solves);
  const includedMoves = entry.solves
    .filter((_, index) => !excluded.has(index))
    .map((solve) => solve.moves)
    .filter((moves): moves is number => typeof moves === "number" && Number.isFinite(moves));
  if (includedMoves.length === 0) return undefined;
  return Math.round(includedMoves.reduce((sum, moves) => sum + moves, 0) / includedMoves.length);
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

function avgTrim(values: number[]) {
  return avgTrimByCount(values, 1, 1);
}

function avgTrimByCount(values: number[], trimBest: number, trimWorst: number) {
  if (values.length <= trimBest + trimWorst) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const trimmed = sorted.slice(trimBest, sorted.length - trimWorst);
  return trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length;
}

function averageOfSolves(values: number[], sampleSize: CfopAverageSize) {
  const trimCount = Math.ceil(sampleSize / 20);
  return avgTrimByCount(values, trimCount, trimCount);
}

function formatStableScoreMeta(settings: AverageTimeSettings) {
  if (settings.method === "arithmetic") return `最近 ${settings.sampleSize} 次算术平均`;
  if (settings.method === "median") return `最近 ${settings.sampleSize} 次中位数`;

  const removed: string[] = [];
  if (settings.trimBest > 0) removed.push(`最快 ${settings.trimBest} 次`);
  if (settings.trimWorst > 0) removed.push(`最慢 ${settings.trimWorst} 次`);
  return removed.length > 0 ? `最近 ${settings.sampleSize} 次去掉${removed.join("和")}` : `最近 ${settings.sampleSize} 次去极值平均`;
}

function quantile(sortedValues: number[], ratio: number) {
  if (sortedValues.length === 0) return 0;
  const index = Math.min(sortedValues.length - 1, Math.max(0, Math.round((sortedValues.length - 1) * ratio)));
  return sortedValues[index];
}

function trendDomain(points: number[], metric: TrendMetric) {
  const sorted = [...points].sort((a, b) => a - b);
  const rawMin = sorted[0];
  const rawMax = sorted.at(-1) ?? rawMin;
  const domainMin = points.length >= TREND_DOMAIN_MIN_POINTS
    ? quantile(sorted, TREND_DOMAIN_LOWER_QUANTILE)
    : rawMin;
  const domainMax = points.length >= TREND_DOMAIN_MIN_POINTS
    ? quantile(sorted, TREND_DOMAIN_UPPER_QUANTILE)
    : rawMax;
  const range = Math.max(1, domainMax - domainMin);
  const padding = Math.max(range * TREND_RANGE_PADDING_RATIO, TREND_MIN_PADDING[metric]);
  return {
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

  const dx = coords.slice(0, -1).map((point, index) => Math.max(1, coords[index + 1].x - point.x));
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
  values: Array<number | null>,
  pointForValue: (value: number, index: number) => ChartPoint,
) {
  const paths: string[] = [];
  let segment: ChartPoint[] = [];
  values.forEach((value, index) => {
    if (value == null) {
      if (segment.length > 0) paths.push(createMonotoneCubicPath(segment));
      segment = [];
      return;
    }
    segment.push(pointForValue(value, index));
  });
  if (segment.length > 0) paths.push(createMonotoneCubicPath(segment));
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

function normalizedAverageSampleSize(settings: AverageTimeSettings) {
  return clampStatsInteger(settings.sampleSize, 1, 100);
}

function normalizedTrimCount(value: number) {
  return clampStatsInteger(value, 0, 20);
}

function averageValueForWindow(sample: number[], settings: AverageTimeSettings) {
  if (sample.length === 0) return null;
  const window = sample.length > normalizedAverageSampleSize(settings)
    ? sample.slice(-normalizedAverageSampleSize(settings))
    : sample;

  if (settings.method === "median") {
    const sorted = [...window].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  }

  if (settings.method === "trimmed") {
    const trimBest = normalizedTrimCount(settings.trimBest);
    const trimWorst = normalizedTrimCount(settings.trimWorst);
    if (window.length <= trimBest + trimWorst) return null;
    const sorted = [...window].sort((a, b) => a - b);
    const trimmed = sorted.slice(trimBest, sorted.length - trimWorst);
    if (trimmed.length === 0) return null;
    return trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length;
  }

  return window.reduce((sum, value) => sum + value, 0) / window.length;
}

function rollingAverageValues(points: Array<number | null>, settings: AverageTimeSettings) {
  const sampleSize = normalizedAverageSampleSize(settings);
  const sample: number[] = [];
  return points.map((value) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
    sample.push(value);
    if (sample.length > sampleSize) sample.shift();
    return averageValueForWindow(sample, settings);
  });
}

function summarizeSolveRecords(history: SolveHistoryEntry[], settings: AverageTimeSettings) {
  if (history.length === 0) return { pb: null, ao5: null, stableScore: null, ao100: null, count: 0 };

  const latest5: number[] = [];
  const latest100: number[] = [];
  const stableSample: number[] = [];
  const sampleSize = normalizedAverageSampleSize(settings);
  let pb: number | null = null;

  for (let index = 0; index < history.length; index++) {
    const ms = history[index].ms;
    if (!Number.isFinite(ms) || ms <= 0) continue;
    pb = pb == null ? ms : Math.min(pb, ms);
    if (index < 5) latest5.push(ms);
    if (index < 100) latest100.push(ms);
    if (stableSample.length < sampleSize) stableSample.push(ms);
  }

  return {
    pb,
    ao5: history.length >= 5 ? averageOfSolves(latest5, 5) : null,
    stableScore: history.length >= sampleSize ? averageValueForWindow(stableSample, settings) : null,
    ao100: history.length >= 100 ? averageOfSolves(latest100, 100) : null,
    count: history.length,
  };
}

function summarizeDailyLevels(dailyLevels: DailyLevelEntry[], todayLocalDate: string): DailyLevelSummary {
  const entries = [...dailyLevels].sort((a, b) => a.completedAt - b.completedAt);
  const points: number[] = [];
  let min = 0;
  let max = 0;
  let today: DailyLevelEntry | null = null;
  let bestEntry: DailyLevelEntry | null = null;

  entries.forEach((entry, index) => {
    points.push(entry.averageMs);
    if (index === 0) {
      min = entry.averageMs;
      max = entry.averageMs;
    } else {
      min = Math.min(min, entry.averageMs);
      max = Math.max(max, entry.averageMs);
    }
    if (entry.localDate === todayLocalDate) today = entry;
    if (!bestEntry || entry.averageMs < bestEntry.averageMs) bestEntry = entry;
  });

  return {
    rows: entries.toReversed(),
    today,
    bestEntry,
    trend: { entries, points, min, max },
  };
}

export function StatsApp() {
  return (
    <LocalDataPage className="lf-stats-app">
      <StatsContent />
    </LocalDataPage>
  );
}

function StatsContent() {
  const { t, locale } = useLanguage();
  const [history, setHistory] = useState<SolveHistoryEntry[]>(loadSolveHistory);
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
  const trendSvgRef = useRef<SVGSVGElement | null>(null);
  const [trendChartSize, setTrendChartSize] = useState(TREND_INITIAL_SIZE);
  const dailyLevelChartRef = useRef<SVGSVGElement | null>(null);
  const dailyLevelTableRef = useRef<HTMLTableElement | null>(null);
  const [dailyLevelChartSize, setDailyLevelChartSize] = useState({ width: 720, height: 280 });
  const [selectedDailyLevelId, setSelectedDailyLevelId] = useState<string | null>(null);
  const [openTrendDropdown, setOpenTrendDropdown] = useState<"metric" | "phase" | "range" | "dailyRange" | null>(null);
  const [heatmapTip, setHeatmapTip] = useState<HeatmapTip | null>(null);
  const [dailyLevelTip, setDailyLevelTip] = useState<DailyLevelTip | null>(null);
  const [isDailyHistoryOpen, setIsDailyHistoryOpen] = useState(false);
  const dailyHistoryCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    function refreshArchiveData() {
      setHistory(loadSolveHistory());
      setDailyLevels(loadDailyLevels());
      setDailyPractice(loadDailyPracticeSecondsWithPendingSession());
      setAverageSettings(loadAverageTimeSettings());
    }

    return subscribeStatisticsArchiveChange(refreshArchiveData);
  }, []);

  useEffect(() => {
    if (!trendCfopTip) return;

    function clearWhenOutsideTrend(event: PointerEvent | MouseEvent) {
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!(target instanceof Element) || !target.closest(".st-trend")) {
        setTrendCfopTip(null);
      }
    }

    window.addEventListener("pointermove", clearWhenOutsideTrend);
    window.addEventListener("mousemove", clearWhenOutsideTrend);
    return () => {
      window.removeEventListener("pointermove", clearWhenOutsideTrend);
      window.removeEventListener("mousemove", clearWhenOutsideTrend);
    };
  }, [trendCfopTip]);

  useEffect(() => {
    if (!openTrendDropdown) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenTrendDropdown(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openTrendDropdown]);

  const records = useMemo(() => summarizeSolveRecords(history, averageSettings), [averageSettings, history]);
  const stableScoreMeta = useMemo(() => formatStableScoreMeta(averageSettings), [averageSettings]);
  const trendRangeOptions = useMemo(
    () => [
      { key: "all" as const, label: t("显示全部") },
      ...TREND_RANGE_LIMITS.filter((range) => history.length >= range.count).map((range) => ({
        key: range.key,
        label: range.label,
      })),
    ],
    [history.length, t],
  );
  const effectiveTrendRange = trendRangeOptions.some((option) => option.key === trendRange) ? trendRange : "all";

  const trend = useMemo(() => {
    const rangeLimit = effectiveTrendRange === "all" ? null : Number(effectiveTrendRange);
    const rangeHistory = rangeLimit == null ? history : history.slice(0, rangeLimit);
    const entries = [...rangeHistory].reverse();
    const points = entries.map((entry) => trendPointValue(entry, trendMetric, trendPhaseFilter));
    const domainPoints = points.filter((point): point is number => typeof point === "number");
    if (domainPoints.length === 0) return { entries, points, min: 0, max: 0, stableScore: [] as Array<number | null>, best: null as number | null };
    const trendAverageSettings = trendMetric === "tps" && averageSettings.method === "trimmed"
      ? { ...averageSettings, trimBest: averageSettings.trimWorst, trimWorst: averageSettings.trimBest }
      : averageSettings;
    const stableScore = rollingAverageValues(points, trendAverageSettings);
    const best = domainPoints.reduce((currentBest, value) => trendMetric === "tps" ? Math.max(currentBest, value) : Math.min(currentBest, value), domainPoints[0]);
    const { min, max } = trendDomain(domainPoints, trendMetric);
    return { entries, points, min, max, stableScore, best };
  }, [averageSettings, effectiveTrendRange, history, trendMetric, trendPhaseFilter]);
  const showTrendPb = trendPhaseFilter === "all";
  const hasTrendPoints = trend.best != null;
  const activeTrendPointIndex = trendCfopTip?.pointIndex;

  useEffect(() => {
    const svg = trendSvgRef.current;
    if (!svg) return;
    const updateChartSize = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      setTrendChartSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    updateChartSize();
    const observer = new ResizeObserver(updateChartSize);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasTrendPoints]);

  useEffect(() => {
    if (activeTrendPointIndex == null) return;

    function refreshTrendTipPosition() {
      setTrendCfopTip((current) => {
        if (!current) return current;
        const entry = trend.entries[current.pointIndex];
        const point = trendSvgRef.current?.querySelector<SVGCircleElement>(`[data-trend-index="${current.pointIndex}"]`);
        if (!point || !entry) return current;
        return {
          ...current,
          entry,
          pointKey: `${entry.ts}-${current.pointIndex}`,
          ...getTrendTipPosition(point),
        };
      });
    }

    window.addEventListener("scroll", refreshTrendTipPosition, true);
    window.addEventListener("resize", refreshTrendTipPosition);
    return () => {
      window.removeEventListener("scroll", refreshTrendTipPosition, true);
      window.removeEventListener("resize", refreshTrendTipPosition);
    };
  }, [activeTrendPointIndex, trend.entries]);

  const heatmap = useMemo(() => {
    const days = new Map<string, number>();
    const practiceSecondsByDate = new Map(dailyPractice.map((entry) => [entry.localDate, entry.seconds]));
    history.forEach((entry) => {
      const date = new Date(entry.ts);
      const key = getDailyTestDateKey(date);
      days.set(key, (days.get(key) || 0) + 1);
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currentWeekStart = new Date(today);
    currentWeekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const grid = Array.from({ length: HEATMAP_WEEK_COUNT }, (_, colIndex) => {
      const weekStart = new Date(currentWeekStart);
      weekStart.setDate(currentWeekStart.getDate() - (HEATMAP_WEEK_COUNT - 1 - colIndex) * 7);
      return Array.from({ length: 7 }, (_, dayIndex) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + dayIndex);
        const key = getDailyTestDateKey(date);
        const isFuture = date > today;
        const count = isFuture ? 0 : days.get(key) || 0;
        const practiceSeconds = isFuture ? undefined : practiceSecondsByDate.get(key);
        const heatSeconds = practiceSeconds ?? count * HEATMAP_ESTIMATED_SECONDS_PER_SOLVE;
        return { date, count, practiceSeconds: practiceSeconds ?? null, heatSeconds, isFuture };
      });
    });
    const total = history.length;
    const practiceDates = new Set([...days.keys(), ...practiceSecondsByDate.keys()]);
    const totalPracticeSeconds = Array.from(practiceDates).reduce((sum, key) => (
      sum + (practiceSecondsByDate.get(key) ?? (days.get(key) || 0) * HEATMAP_ESTIMATED_SECONDS_PER_SOLVE)
    ), 0);
    const activeDays = days.size;
    const todayPracticeSeconds = practiceSecondsByDate.get(getDailyTestDateKey(today)) ?? 0;
    const monthLabels = grid.map((col, index) => {
      const month = col[0]?.date.getMonth();
      const prevMonth = index > 0 ? grid[index - 1]?.[0]?.date.getMonth() : null;
      if (month == null || (index > 0 && month === prevMonth)) return "";
      return t(`${month + 1}月`);
    });
    return { activeDays, grid, monthLabels, today, todayPracticeSeconds, total, totalPracticeSeconds };
  }, [dailyPractice, history, t]);

  const cfopBreakdown = useMemo(() => {
    const entries = history
      .filter((entry) => Number.isFinite(entry.ms) && entry.cfop && Object.values(entry.cfop).some((value) => typeof value === "number"))
      .slice(0, cfopAverageSize);
    if (entries.length < cfopAverageSize) {
      return {
        average: null,
        phaseTimes: CFOP_OVERVIEW_PHASES.map(() => null),
        distribution: null,
        count: entries.length,
      };
    }
    const phaseTimes = CFOP_OVERVIEW_PHASES.map(({ key }) => avgTrim(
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
  }, [cfopAverageSize, history]);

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

  const todayLocalDate = getDailyTestDateKey();
  const dailyLevelSummary = useMemo(
    () => summarizeDailyLevels(dailyLevels, todayLocalDate),
    [dailyLevels, todayLocalDate],
  );
  const todayDailyLevel = dailyLevelSummary.today;
  const dailyLevelRows = dailyLevelSummary.rows;
  const bestDailyLevel = dailyLevelSummary.bestEntry?.averageMs ?? null;
  const dailyLevelTrend = useMemo(() => {
    if (dailyLevelRange === "all") return dailyLevelSummary.trend;
    const firstDay = new Date(`${todayLocalDate}T00:00:00`);
    firstDay.setDate(firstDay.getDate() - Number(dailyLevelRange) + 1);
    const firstDate = getDailyTestDateKey(firstDay);
    return summarizeDailyLevels(
      dailyLevels.filter((entry) => entry.localDate >= firstDate && entry.localDate <= todayLocalDate),
      todayLocalDate,
    ).trend;
  }, [dailyLevels, dailyLevelRange, dailyLevelSummary, todayLocalDate]);
  const dailyBoardRows = useMemo(() => dailyLevelTrend.entries.toReversed(), [dailyLevelTrend.entries]);
  const selectedDailyLevel = dailyBoardRows.find((entry) => entry.id === selectedDailyLevelId) ?? dailyBoardRows[0];
  const activeDailyLevelId = dailyLevelTip?.entry.id ?? selectedDailyLevel?.id;
  const recentSevenDailyAverage = dailyLevelRows.length === 0
    ? null
    : dailyLevelRows.slice(0, 7).reduce((sum, entry) => sum + entry.averageMs, 0) / Math.min(7, dailyLevelRows.length);
  const hasDailyLevelPoints = dailyLevelTrend.points.length > 0;
  useEffect(() => {
    if (!hasDailyLevelPoints) return;
    const svg = dailyLevelChartRef.current;
    if (!svg) return;
    const updateChartSize = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      setDailyLevelChartSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    updateChartSize();
    const observer = new ResizeObserver(updateChartSize);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasDailyLevelPoints]);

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
        const index = dailyLevelTrend.entries.findIndex((entry) => current.entry.id === entry.id);
        const entry = dailyLevelTrend.entries[index];
        const target = dailyLevelChartRef.current?.querySelector<SVGCircleElement>(`[data-point-index="${index}"]`);
        return entry && target ? { ...current, entry, ...getDailyLevelTipPosition(target) } : null;
      });
    }

    window.addEventListener("scroll", refreshDailyLevelTipPosition, true);
    window.addEventListener("resize", refreshDailyLevelTipPosition);
    return () => {
      window.removeEventListener("scroll", refreshDailyLevelTipPosition, true);
      window.removeEventListener("resize", refreshDailyLevelTipPosition);
    };
  }, [dailyLevelTipEntryId, dailyLevelTrend.entries]);

  useEffect(() => {
    if (!isDailyHistoryOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dailyHistoryCloseRef.current?.focus();

    function closeDailyHistoryOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsDailyHistoryOpen(false);
    }

    window.addEventListener("keydown", closeDailyHistoryOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeDailyHistoryOnEscape);
    };
  }, [isDailyHistoryOpen]);

  function showTrendPointTip(entry: SolveHistoryEntry, pointKey: string, pointIndex: number, target: SVGCircleElement) {
    setTrendGuideIndex(pointIndex);
    setTrendCfopTip({
      entry,
      pointKey,
      pointNumber: pointIndex + 1,
      pointIndex,
      ...getTrendTipPosition(target),
    });
  }

  function clearTrendHover() {
    setTrendGuideIndex(null);
    setTrendCfopTip(null);
  }

  function selectDailyChartPoint(index: number) {
    const entry = dailyLevelTrend.entries[index];
    if (!entry) return;
    setSelectedDailyLevelId(entry.id);
    revealDailyLevelRow(dailyLevelTableRef.current, dailyBoardRows.length - 1 - index);
  }

  function showHeatmapTip(cell: HeatmapCell, event: ReactPointerEvent<HTMLDivElement>) {
    const dateLabel = `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, "0")}-${String(cell.date.getDate()).padStart(2, "0")}`;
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
    const trendPhaseName = TREND_PHASE_FILTER_NAMES[trendPhaseFilter];
    const trendMetricName = trendMetric === "tps" ? "TPS" : trendMetric === "moves" ? t("步数") : t("用时");
    const trendSubjectName = trendPhaseFilter === "all" ? trendMetricName : t(`${trendPhaseName}阶段${trendMetricName}`);
    if (!hasTrendPoints) return <div className="chart-empty">{trendPhaseFilter === "all" ? (trendMetric === "moves" ? t("暂无步数数据") : t("无数据")) : t(`暂无${trendSubjectName}数据`)}</div>;

    const { width, height } = trendChartSize;
    const { entries, points, min, max, stableScore, best } = trend;
    const axis = trendAxisScale(min, max, trendMetric);
    const axisTitle = trendMetric === "time" ? `${trendMetricName} (s)` : trendMetricName;
    const yLabels = axis.ticks.map((tick) => fmtTrendAxisValue(tick, trendMetric));
    const padLeft = Math.max(32, 10 + Math.max(...yLabels.map((label) => label.length)) * 7);
    const padRight = 12;
    const padTop = 34;
    const plotRight = width - padRight;
    const plotBottom = height - 20;
    const plotWidth = Math.max(1, plotRight - padLeft);
    const plotHeight = plotBottom - padTop;
    const x = (index: number) => padLeft + plotWidth * (points.length === 1 ? 0.5 : index / (points.length - 1));
    const y = (value: number) => plotBottom - plotHeight * ((value - axis.min) / (axis.max - axis.min));
    const xTickIndexes = trendTickIndexes(points.length, plotWidth);
    const stableScorePath = createSegmentedMonotoneCubicPath(stableScore, (value, index) => ({ x: x(index), y: y(value) }));
    const guideIndex = trendGuideIndex == null ? -1 : Math.min(points.length - 1, Math.max(0, trendGuideIndex));
    const guideAtRight = x(guideIndex) > width / 2;
    const pbIndex = showTrendPb && best != null && best >= axis.min && best <= axis.max ? points.lastIndexOf(best) : -1;
    const pbAtRight = x(pbIndex) > width / 2;

    function handleTrendPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = (event.clientX - rect.left) * width / rect.width;
      const rawIndex = ((svgX - padLeft) / plotWidth) * (points.length - 1);
      const index = Math.min(points.length - 1, Math.max(0, Math.round(rawIndex)));
      setTrendGuideIndex(index);
      setTrendCfopTip(null);
    }

    return (
      <svg
        ref={trendSvgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="trend-svg"
        role="img"
        aria-label={t(`${trendSubjectName}趋势图`)}
        onPointerMove={handleTrendPointerMove}
        onPointerLeave={clearTrendHover}
        onMouseLeave={clearTrendHover}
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
          {points.map((value, index) => {
            if (value == null) return null;
            const entry = entries[index];
            const pointKey = `${entry.ts}-${index}`;
            const isActive = trendCfopTip?.pointKey === pointKey;
            const isBest = index === pbIndex;
            const pointX = x(index);
            const pointY = y(value);
            return (
              <g key={pointKey}>
                {isActive && <circle className="trend-active-ring" cx={pointX} cy={pointY} r="5" />}
                <circle
                  className={isBest ? "trend-pb-point" : "trend-single-point"}
                  cx={pointX}
                  cy={pointY}
                  r={isBest ? 3 : 1.5}
                />
                <circle
                  className="trend-hit-point"
                  data-trend-index={index}
                  cx={pointX}
                  cy={pointY}
                  r="9"
                  tabIndex={value >= axis.min && value <= axis.max ? 0 : -1}
                  aria-label={t(`第 ${index + 1} 次${trendSubjectName} ${fmtTrendValue(value, trendMetric)}`)}
                  onBlur={() => setTrendCfopTip(null)}
                  onPointerEnter={(event) => {
                    event.stopPropagation();
                    showTrendPointTip(entry, pointKey, index, event.currentTarget);
                  }}
                  onPointerMove={(event) => {
                    event.stopPropagation();
                    showTrendPointTip(entry, pointKey, index, event.currentTarget);
                  }}
                  onPointerLeave={() => setTrendCfopTip(null)}
                  onFocus={(event) => showTrendPointTip(entry, pointKey, index, event.currentTarget)}
                />
              </g>
            );
          })}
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
              <MetricText as="tspan">{t(`成绩走势 ${fmtTrendValue(stableScore[guideIndex] ?? null, trendMetric)}`)}</MetricText>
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
    const { entries, points, min, max } = dailyLevelTrend;
    if (points.length === 0) return <div className="chart-empty">{t("暂无每日测试数据")}</div>;

    const { width, height } = dailyLevelChartSize;
    const padding = Math.max(120, (max - min) * 0.03);
    const axis = trendAxisScale(Math.max(0, min - padding), max + padding, "time");
    const yLabels = axis.ticks.map((tick) => fmtTrendAxisValue(tick, "time"));
    const padLeft = Math.max(32, 10 + Math.max(...yLabels.map((label) => label.length)) * 7);
    const padTop = 10;
    const plotRight = width - 12;
    const plotBottom = height - 20;
    const plotWidth = Math.max(1, plotRight - padLeft);
    const plotHeight = plotBottom - padTop;
    const x = (index: number) => padLeft + plotWidth * (points.length === 1 ? 0.5 : index / (points.length - 1));
    const y = (ms: number) => plotBottom - plotHeight * (ms - axis.min) / (axis.max - axis.min);
    const xTickIndexes = sampledTickIndexes(points.length, clampStatsInteger(Math.floor(plotWidth / 122) + 1, 2, 6));
    const spansYears = entries[0].localDate.slice(0, 4) !== entries.at(-1)?.localDate.slice(0, 4);
    const linePath = createMonotoneCubicPath(points.map((ms, index) => ({ x: x(index), y: y(ms) })));
    const hoverIndex = dailyLevelTip ? entries.findIndex((entry) => entry.id === dailyLevelTip.entry.id) : -1;

    function dailyPointIndex(svg: SVGSVGElement, clientX: number) {
      const rect = svg.getBoundingClientRect();
      const svgX = (clientX - rect.left) * width / Math.max(1, rect.width);
      const rawIndex = (svgX - padLeft) / plotWidth * (points.length - 1);
      return Math.min(points.length - 1, Math.max(0, Math.round(rawIndex)));
    }

    function handleDailyPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const svg = event.currentTarget;
      const index = dailyPointIndex(svg, event.clientX);
      const entry = entries[index];
      const followTable = event.pointerType === "mouse" && event.buttons === 0;
      if (entry.id === dailyLevelTipEntryId && followTable === Boolean(dailyLevelTip?.followTable)) return;
      const point = svg.querySelector<SVGCircleElement>(`[data-point-index="${index}"]`);
      if (point) setDailyLevelTip({ entry, followTable, ...getDailyLevelTipPosition(point) });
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
            textAnchor={points.length === 1 ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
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
                  if (svg) selectDailyChartPoint(dailyPointIndex(svg, event.clientX));
                }}
                onFocus={(event) => setDailyLevelTip({ entry, ...getDailyLevelTipPosition(event.currentTarget) })}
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
        onPointerEnter={() => setOpenTrendDropdown(id)}
        onPointerLeave={() => setOpenTrendDropdown((current) => (current === id ? null : current))}
        onFocus={() => setOpenTrendDropdown(id)}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
          setOpenTrendDropdown((current) => (current === id ? null : current));
        }}
      >
        <button
          type="button"
          className="trend-dropdown-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={label}
          onClick={() => setOpenTrendDropdown(id)}
        >
          <span>{t(activeOption.label)}</span>
          <i aria-hidden="true"></i>
        </button>
        <div className="trend-dropdown-menu" role="menu" aria-label={label}>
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
              { key: "ao5", label: "AO5", value: records.ao5, hint: t("最近 5 次去掉首尾") },
              { key: "stable", label: t("稳定成绩"), value: records.stableScore, hint: t(stableScoreMeta) },
              { key: "ao100", label: "AO100", value: records.ao100, hint: t("最近 100 次去掉 10 次") },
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
              <div className="st-daily-title-block">
                <div className="ui-section-title-line">
                  <div className="ui-section-title">{t("每日能力水平")}</div>
                  <div className="ui-section-kicker">DAILY LEVEL</div>
                </div>
                {todayDailyLevel && (
                  <div className="dl-today-result">
                    <span>{t("今日成绩")}</span>
                    <b>{fmtStatsTime(todayDailyLevel.averageMs)}</b>
                  </div>
                )}
              </div>
              <div className="dl-head-controls">
                <dl className="dl-head-summary">
                  {[
                    { label: "近 7 次平均", value: recentSevenDailyAverage },
                    { label: "历史最佳", value: bestDailyLevel },
                  ].map(({ label, value }) => (
                    <div key={label} className="dl-head-metric">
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
            {dailyLevelTip && createPortal(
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
                  {(() => {
                    const excluded = getDailyLevelExcludedSolveIndexes(dailyLevelTip.entry.solves);
                    return dailyLevelTip.entry.solves.map((solve, i) => {
                      const isExcluded = excluded.has(i);
                      return (
                        <div key={i} className={`dl-tip-row${isExcluded ? " excluded" : ""}`}>
                          <span>{i + 1}</span>
                          <b>{fmtShort(solve.ms)}</b>
                          <em><MetricText>{t(fmtMoveCount(solve.moves))}</MetricText></em>
                        </div>
                      );
                    });
                  })()}
                </div>
                <div className="dl-tip-avg">
                  <span>AO5</span>
                  <b>{fmtShort(dailyLevelTip.entry.averageMs)}</b>
                  <em><MetricText>{t(fmtMoveCount(averageDailyLevelMoves(dailyLevelTip.entry)))}</MetricText></em>
                </div>
              </div>,
              document.body,
            )}
            {isDailyHistoryOpen && createPortal(
              <div className="dl-history-backdrop" onMouseDown={() => setIsDailyHistoryOpen(false)}>
                <section
                  className="dl-history-dialog ui-info-panel"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="daily-history-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <div className="dl-history-dialog-head">
                    <div>
                      <div className="ui-section-title-line">
                        <h2 className="ui-section-title" id="daily-history-title">{t("全部每日成绩")}</h2>
                        <div className="ui-section-kicker">DAILY LEVEL</div>
                      </div>
                      <p><span className="metric-value">{dailyLevelRows.length}</span> {t("天测试")}</p>
                    </div>
                    <button
                      ref={dailyHistoryCloseRef}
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
                    <div className="dl-history-table-wrap">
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
                                <td className="dl-history-moves"><MetricText>{t(fmtMoveCount(averageDailyLevelMoves(entry)))}</MetricText></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>,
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
              <div className="st-heat-summary" aria-label={t("全部历史练习摘要")}>
                <span>{t("活跃天数")}{" "}<b className="metric-value">{heatmap.activeDays}</b></span>
                <span>{t("练习次数")}{" "}<b className="metric-value">{heatmap.total}</b></span>
                <span>{t("训练总时长")}{" "}<b><MetricText>{t(fmtPracticeDuration(heatmap.totalPracticeSeconds))}</MetricText></b></span>
              </div>
            </div>
            <div className="hm-panel">
              <div className="hm-panel-top">
                <div className="hm-focus">
                  <span className="hm-focus-k">{t("今日")}</span>
                  <span className="hm-focus-v">
                    {heatmap.today.getMonth() + 1}/{heatmap.today.getDate()}
                  </span>
                  <span className="hm-focus-k">{t("今日练习时长")}</span>
                  <span className="hm-focus-v">
                    <MetricText>{t(fmtPracticeMinutesCompact(heatmap.todayPracticeSeconds))}</MetricText>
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
                <div className="hm-grid" role="img" aria-label={t("最近 16 周每天练习热力图")}>
                  <div className="hm-day-labels">
                    {[t("一"), t("二"), t("三"), t("四"), t("五"), t("六"), t("日")].map((day) => (
                      <div key={day} className="hm-dl">{day}</div>
                    ))}
                  </div>
                  <div className="hm-cols">
                    {heatmap.grid.map((col, colIndex) => (
                      <div key={colIndex} className="hm-col">
                        {col.map((cell, dayIndex) => {
                          const intensity = Math.min(1, cell.heatSeconds / HEATMAP_FULL_SECONDS);
                          const level = cell.heatSeconds <= 0 ? 0 : Math.ceil(intensity * 4);
                          return (
                            <div
                              key={dayIndex}
                              className={`hm-cell${cell.isFuture ? " hm-cell-future" : ""}`}
                              data-level={level}
                              aria-label={cell.isFuture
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
              <span>{heatmapTip.dateLabel}</span>
              <b>{heatmapTip.count}</b>
              <em>{heatmapTip.count > 0 ? t("次练习") : t("暂无练习")}</em>
              {heatmapTip.practiceSeconds != null ? (
                <small className="hm-tip-duration">{t("练习时长")}{" "}<MetricText>{t(fmtPracticeMinutes(heatmapTip.practiceSeconds))}</MetricText></small>
              ) : null}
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
                  <span><span className="trend-legend-line" aria-hidden="true" />{t("成绩走势")}</span>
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
                <div className="cfop-point-badge" aria-label={t(`当前练习编号 ${trendCfopTip.pointNumber}`)}>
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
                      AO{size}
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
                        <dd>{selectedSolveMoves} <span>{t("步")}</span></dd>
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
                          title={fmtShort(ms)}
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
                    {CFOP_OVERVIEW_PHASES.map(({ key, name, color }, index) => {
                      const ms = cfopPhaseTimes[index];
                      return (
                        <div key={key} className="cfop-phase-row">
                          <dt>{name}</dt>
                          <dd>
                            <span className="cfop-phase-bar" aria-hidden="true" style={{ width: `${(ms ?? 0) / cfopScale * 100}%`, backgroundColor: color }} />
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
                    : <span><MetricText>{t(`已有 ${cfopBreakdown.count}/${cfopAverageSize} 次包含 CFOP 阶段数据的成绩。`)}</MetricText></span>}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
  );
}
