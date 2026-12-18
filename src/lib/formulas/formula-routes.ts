import { FORMULA_CATALOG, type FormulaItem, type FormulaKey } from "@/lib/formulas/formulas-data";

export function formulaPath(category: FormulaKey, caseId?: string) {
  const path = `/formulas/${category}`;
  if (!caseId) return path;
  const slug = caseId.startsWith(`${category}-`) ? caseId.slice(category.length + 1) : caseId;
  return `${path}/${slug}${category === "pll" ? "-perm" : ""}`;
}

export type FormulaRoute = { category: FormulaKey; item?: FormulaItem };

export const formulaRoutes = new Map<string, FormulaRoute>();
for (const category of Object.keys(FORMULA_CATALOG) as FormulaKey[]) {
  formulaRoutes.set(formulaPath(category), { category });
  for (const item of FORMULA_CATALOG[category].items) {
    formulaRoutes.set(formulaPath(category, item.id), { category, item });
  }
}
