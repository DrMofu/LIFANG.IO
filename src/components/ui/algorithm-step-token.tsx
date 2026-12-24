import { MoveToken } from "@/components/ui/move-token";

export type AlgorithmStepStatus = "pending" | "partial" | "correct" | "wrong";

type AlgorithmStepTokenProps = {
  move: string;
  index: number;
  status?: AlgorithmStepStatus;
  active?: boolean;
  showIndex?: boolean;
  className?: string;
  onPlayStep?(index: number): void;
};

export function AlgorithmStepToken({
  move,
  index,
  status = "pending",
  active = false,
  showIndex = true,
  className,
  onPlayStep,
}: AlgorithmStepTokenProps) {
  const classes = [
    "algo-tok",
    status === "partial" ? "partial" : "",
    status === "correct" ? "done" : "",
    status === "wrong" ? "wrong" : "",
    active ? "next" : "",
    className,
  ].filter(Boolean).join(" ");
  const content = <>
    {showIndex && <span className="algo-tok-index">{index + 1}</span>}
    <MoveToken move={move} />
  </>;
  if (!onPlayStep) return <span className={classes}>{content}</span>;
  return (
    <button type="button" className={classes} aria-current={active ? "step" : undefined}
      aria-label={`${index + 1}. ${move}`} onClick={() => onPlayStep(index)}>
      {content}
    </button>
  );
}
