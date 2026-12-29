import { Star } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { groupAlgorithmRows } from "@/components/formulas/formula-algorithm-display";
import { FormulaMethodSelect, FormulaStatusSelect } from "@/components/formulas/formula-method-select";
import { useLanguage } from "@/components/i18n/language-provider";
import { AlgorithmStepToken, type AlgorithmStepStatus } from "@/components/ui/algorithm-step-token";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import type { FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";

export function FormulaPanel({
  active, methods, onMethodChange, image, rotationOffset, learningStatus,
  onLearningStatusChange, favorite, onToggleFavorite, children,
}: {
  active: FormulaVariantItem;
  methods: FormulaVariantItem[];
  onMethodChange(method: FormulaVariantItem): void;
  image?: ReactNode;
  rotationOffset?: number;
  learningStatus: FormulaLearningStatus;
  onLearningStatusChange(status: FormulaLearningStatus): void;
  favorite: boolean;
  onToggleFavorite(): void;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="formula-primary-panel practice-card ui-info-panel">
      <div className="formula-main-section">
        <div className="formula-hero">
          <div className="formula-hero-image" aria-hidden="true">{image}</div>
          <div className="formula-hero-info">
            <div className="formula-hero-title">
              <h2 className="ui-section-title">{t(active.caseName)}</h2>
              <FormulaStatusSelect key={rotationOffset} status={learningStatus} onChange={onLearningStatusChange} />
              <button type="button" className="formula-favorite" aria-label={t("收藏")} aria-pressed={favorite}
                onClick={onToggleFavorite}>
                <Star size={18} fill={favorite ? "currentColor" : "none"} aria-hidden />
              </button>
            </div>
            <FormulaMethodSelect active={active} methods={methods} onChange={onMethodChange} />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

// The carousel keeps both lists mounted, even while one is inert.
export function followFormulaStep(list: HTMLElement, step: HTMLElement) {
  const slide = list.closest(".practice-mobile-slide");
  function reveal() {
    if (slide?.hasAttribute("inert") || !list.clientHeight) return;
    // On short screens the card itself can scroll as well as the list.
    for (const container of [list, slide?.querySelector<HTMLElement>(".ui-info-panel")]) {
      if (!container || container.scrollHeight <= container.clientHeight) continue;
      const bounds = container.getBoundingClientRect();
      const target = step.getBoundingClientRect();
      if (target.top < bounds.top || target.bottom > bounds.bottom) {
        container.scrollTop += target.top - bounds.top - (container.clientHeight - target.height) / 2;
      }
    }
  }
  reveal();
  const resize = new ResizeObserver(reveal);
  resize.observe(list);
  const visibility = new MutationObserver(reveal);
  if (slide) visibility.observe(slide, { attributes: true, attributeFilter: ["inert"] });
  return () => {
    visibility.disconnect();
    resize.disconnect();
  };
}

export function FormulaSteps({ algo, fingerMoves, showTriggers, followIndex, status, activeIndex, onPlayStep }: {
  algo: string;
  fingerMoves?: string[];
  showTriggers: boolean;
  followIndex?: number;
  status?: AlgorithmStepStatus[];
  activeIndex?: number;
  onPlayStep?(index: number): void;
}) {
  const { t } = useLanguage();
  const rows = useMemo(() => groupAlgorithmRows(algo), [algo]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const index = followIndex ?? activeIndex;
  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (!list || index == null || !list.closest(".practice-mobile-slide")) return;
    const token = list.querySelectorAll<HTMLElement>(".algo-tok").item(index);
    if (token) return followFormulaStep(list, token);
  }, [index, rows]);
  return (
    <div ref={scrollRef} className="algo-display" role="group" aria-label={fingerMoves?.join(" ") ?? algo}>
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="algo-row">
          {row.moves.map(({ move, index }) => (
            <AlgorithmStepToken key={index} move={fingerMoves?.[index] ?? move} index={index} status={status?.[index]} active={index === activeIndex} onPlayStep={onPlayStep} />
          ))}
          {showTriggers && !row.moves.some(({move, index}) => fingerMoves && fingerMoves[index] !== move) && (row.triggerName || row.structureNotation) && (
            <span className="algo-trigger-name">
              {row.triggerName ? t(row.triggerName) : <span className="formula-notation">{row.structureNotation}</span>}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
