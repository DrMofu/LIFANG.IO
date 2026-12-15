"use client";

import { FormulaCatalog } from "@/components/formulas/formula-catalog";
import { FormulaPicker, MOBILE_FORMULA_QUERY } from "@/components/formulas/formula-picker";
import { FormulaStage } from "@/components/formulas/formula-stage";
import { useActiveArchiveId } from "@/components/records/use-active-archive-id";
import { LocalDataPage } from "@/components/shell/app-shell";
import { cleanupFormulaRecordSpeedData } from "@/lib/account/user-data-package";
import { normalizeFormulaCase, preferredCaseVariant, type FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { getFormulaLearningStatus, readFormulaLearningStatuses, saveFormulaLearningStatuses, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import {
  getDefaultFormulaState, readAllFormulaStats, readFavs, readFormulaCatalogView, readFormulaState, readMethodPreferences,
  saveFavs, saveFormulaCatalogView, saveFormulaState, saveMethodPreference, subscribeFormulaStorage, type FormulaPageState,
} from "@/lib/formulas/formula-preferences";
import { FORMULAS, type FormulaKey } from "@/lib/formulas/formulas-data";
import { loadAverageTimeSettings } from "@/lib/records/average-time";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const isMobileFormulaLayout = () => window.matchMedia(MOBILE_FORMULA_QUERY).matches;
const serverMobileFormulaLayout = () => false;
const cases = Object.entries(FORMULAS).flatMap(([key, category]) =>
  category.items.map((item) => normalizeFormulaCase(item, key as FormulaKey)),
);

export function FormulasApp() {
  const archiveId = useActiveArchiveId();
  const [externalRevision, setExternalRevision] = useState(0);
  useEffect(() => {
    if (!archiveId) return;
    return subscribeFormulaStorage(archiveId, () => setExternalRevision((revision) => revision + 1));
  }, [archiveId]);
  return (
    <LocalDataPage className="lf-tech-app">
      <FormulaWorkspace key={`${archiveId}:${externalRevision}`} />
    </LocalDataPage>
  );
}

function FormulaWorkspace() {
  const [page, setPage] = useState(() => readFormulaState() ?? getDefaultFormulaState());
  const [catalogView, setCatalogView] = useState(readFormulaCatalogView);
  const [preferences, setPreferences] = useState(readMethodPreferences);
  const [favorites, setFavorites] = useState(readFavs);
  const [stats, setStats] = useState(readAllFormulaStats);
  const [learning, setLearning] = useState(readFormulaLearningStatuses);
  const [averageSettings] = useState(loadAverageTimeSettings);
  const [pickerOpen, setPickerOpen] = useState(false);
  const subscribeLayout = useCallback((onChange: () => void) => {
    const query = window.matchMedia(MOBILE_FORMULA_QUERY);
    const handleChange = () => {
      if (!query.matches) setPickerOpen(false);
      onChange();
    };
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);
  const compact = useSyncExternalStore(subscribeLayout, isMobileFormulaLayout, serverMobileFormulaLayout);

  useEffect(cleanupFormulaRecordSpeedData, []);

  function changePage(patch: Partial<FormulaPageState>) {
    const next = { ...page, ...patch };
    setPage(next);
    saveFormulaState(next);
  }

  const activeCase = cases.find((item) => item.id === page.activeCaseId)
    ?? cases.find((item) => item.sourceCat === page.cat) ?? cases[0];
  const active = preferredCaseVariant(activeCase, preferences);

  function toggleCatalogView() {
    const next = catalogView === "grid" ? "list" : "grid";
    setCatalogView(next);
    saveFormulaCatalogView(next);
  }

  function selectMethod(method: FormulaVariantItem) {
    changePage({ activeCaseId: method.caseId });
    setPreferences((previous) => ({ ...previous, [method.caseId]: method.key }));
    saveMethodPreference(method.caseId, method.key);
    setPickerOpen(false);
  }

  function toggleFavorite() {
    const next = favorites.includes(active.key)
      ? favorites.filter((key) => key !== active.key)
      : [...favorites, active.key];
    setFavorites(next);
    saveFavs(next);
  }

  function changeLearningStatus(status: FormulaLearningStatus) {
    const next = { ...learning, [active.key]: status };
    setLearning(next);
    saveFormulaLearningStatuses(next);
  }

  return (
    <main className="fm-grid">
      <FormulaPicker mobile={compact} open={pickerOpen} onClose={() => setPickerOpen(false)}>
        <FormulaCatalog
          cases={cases}
          active={active}
          page={page}
          view={catalogView}
          onToggleView={toggleCatalogView}
          onPageChange={changePage}
          compact={compact}
          preferences={preferences}
          favorites={favorites}
          stats={stats}
          learning={learning}
          averageSettings={averageSettings}
          onSelect={selectMethod}
        />
      </FormulaPicker>
      <FormulaStage
        key={active.key}
        active={active}
        compactLayout={compact}
        methods={activeCase.variants}
        onMethodChange={selectMethod}
        favorite={favorites.includes(active.key)}
        onToggleFavorite={toggleFavorite}
        shouldSolveToReset={active.sourceCat !== "triggers"}
        stats={stats}
        onStatsChange={(key, value) => setStats((old) => ({ ...old, [key]: value }))}
        learningStatuses={learning}
        learningStatus={getFormulaLearningStatus(learning, active.key)}
        onLearningStatusChange={changeLearningStatus}
        averageSettings={averageSettings}
        formulaPickerOpen={pickerOpen}
        onChooseFormula={() => setPickerOpen(true)}
      />
    </main>
  );
}
