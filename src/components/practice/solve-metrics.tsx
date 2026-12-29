import { useLanguage } from "@/components/i18n/language-provider";
import type { CSSProperties, ReactNode } from "react";

type SolveMetricsProps = { time: string } & (
  | { moves: number | null; tps: string; timeline?: ReactNode }
  | { progress: string }
);

export function renderScoreValue(value: string) {
  return value === "—" ? <span className="score-placeholder">{value}</span> : value;
}

export function SolveMetrics(props: SolveMetricsProps) {
  const { t } = useLanguage();
  const { time } = props;
  const timeline = "timeline" in props && props.timeline;

  return (
    <div className="solve-metric-main" aria-label={"progress" in props
      ? `${time}, ${t("本组进度")} ${props.progress}`
      : `${time}, ${props.moves ?? "—"} ${t(props.moves === 1 ? "moves.one" : "步")}, ${props.tps} TPS`}>
      <span
        className="solve-timeline-trigger"
        tabIndex={timeline ? 0 : undefined}
        aria-describedby={timeline ? "current-solve-timeline" : undefined}
      >
        <em style={{ "--score-length": time.length } as CSSProperties}>{time}</em>
        {timeline}
      </span>
      {"progress" in props ? (
        <div className="trainer-score-progress">
          <small>{t("本组进度")}</small>
          <b>{props.progress}</b>
        </div>
      ) : (
        <div className="solve-metric-secondary">
          <b className="score-moves">{props.moves ?? "—"}<small>{t(props.moves === 1 ? "moves.one" : "步")}</small></b>
          <b className="score-tps">{renderScoreValue(props.tps)}<small>TPS</small></b>
        </div>
      )}
    </div>
  );
}
