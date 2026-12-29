import type { AverageTimeSettings } from "@/lib/records/average-time";

export function englishCount(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function typicalTimeDescription(settings: AverageTimeSettings, unit: "solve" | "rep" = "solve") {
  const { method, sampleSize, trimBest, trimWorst } = settings;
  if (sampleSize === 1) return `Time for the most recent ${unit}.`;
  const sample = `the last ${englishCount(sampleSize, unit)}`;
  if (method === "median") return `Median of ${sample}.`;
  const excluded = [];
  if (method === "trimmed") {
    if (trimBest) excluded.push(`the ${trimBest} fastest`);
    if (trimWorst) excluded.push(`the ${trimWorst} slowest`);
  }
  return `Average of ${sample}${excluded.length ? ", excluding " + excluded.join(" and ") : ""}.`;
}

export function trendLabels(phase: string, metric: "time" | "moves" | "tps") {
  const prefix = phase ? phase + " " : "";
  const subject = prefix + { time: "time", moves: "move count", tps: "TPS" }[metric];
  const empty = prefix + { time: "times", moves: "move counts", tps: "TPS data" }[metric];
  return { subject, empty: `No ${empty} yet` };
}

export function profileSummary(solves: number, days: number) {
  return `${englishCount(solves, "solve")}, ${englishCount(days, "test day")}`;
}

