import { Star } from "lucide-react";
import { useMemo, type ReactNode, type Ref } from "react";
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

export function FormulaSteps({ algo, showTriggers, scrollRef, status, activeIndex, onPlayStep }: {
  algo: string;
  showTriggers: boolean;
  scrollRef?: Ref<HTMLDivElement>;
  status?: AlgorithmStepStatus[];
  activeIndex?: number;
  onPlayStep?(index: number): void;
}) {
  const { t } = useLanguage();
  const rows = useMemo(() => groupAlgorithmRows(algo), [algo]);
  return (
    <div ref={scrollRef} className="algo-display" role="group" aria-label={algo}>
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="algo-row">
          {row.moves.map(({ move, index }) => (
            <AlgorithmStepToken key={index} move={move} index={index} status={status?.[index]} active={index === activeIndex} onPlayStep={onPlayStep} />
          ))}
          {showTriggers && (row.triggerName || row.structureNotation) && (
            <span className="algo-trigger-name">
              {row.triggerName ? t(row.triggerName) : <span className="formula-notation">{row.structureNotation}</span>}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
