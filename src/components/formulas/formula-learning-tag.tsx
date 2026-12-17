import { Circle, CircleCheck, Contrast } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { FORMULA_LEARNING_STATUSES, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";

const statusIcons = { unpracticed: Circle, learning: Contrast, mastered: CircleCheck };

export function FormulaLearningTag({ status, iconOnly = false }: {
  status: FormulaLearningStatus;
  iconOnly?: boolean;
}) {
  const { t } = useLanguage();
  const Icon = statusIcons[status];
  const label = t(FORMULA_LEARNING_STATUSES.find((entry) => entry.key === status)!.label);
  return (
    <span className={`formula-progress status-${status}`}
      role={iconOnly ? "img" : undefined} aria-label={iconOnly ? label : undefined}>
      <Icon size={iconOnly ? 13 : 15} aria-hidden />
      {!iconOnly && label}
    </span>
  );
}
