"use client";
import { useSearchTarget } from "@/lib/search/client";

import { FormulaCatalog } from "@/components/formulas/formula-catalog";
import { FormulaMetadata } from "@/components/formulas/formula-metadata";
import { FormulaPanel, FormulaSteps } from "@/components/formulas/formula-panel";
import { FormulaPicker, MOBILE_FORMULA_QUERY } from "@/components/formulas/formula-picker";
import { FormulaStage } from "@/components/formulas/formula-stage";
import { useLanguage } from "@/components/i18n/language-provider";
import { useActiveArchiveId } from "@/components/records/use-active-archive-id";
import { LocalDataPage } from "@/components/shell/app-shell";
import { cleanupFormulaRecordSpeedData } from "@/lib/account/user-data-package";
import { normalizeFormulaCase, preferredCaseVariant, type FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { getFormulaLearningStatus, readFormulaLearningStatuses, saveFormulaLearningStatuses, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import {
  readFingerModeEnabled, saveFingerModeEnabled,
  formulaRestoreScript, getDefaultFormulaState, readAllFormulaStats, readFavs, readFormulaCatalogView, readFormulaState, readMethodPreferences,
  saveFavs, saveFormulaCatalogView, saveFormulaState, saveMethodPreference, subscribeFormulaStorage, type FormulaCatalogView, type FormulaPageState,
} from "@/lib/formulas/formula-preferences";
import { formulaPath, formulaRoutes, type FormulaRoute } from "@/lib/formulas/formula-routes";
import { FORMULA_CATALOG, type FormulaKey } from "@/lib/formulas/formulas-data";
import { localizedPath, withoutLocale } from "@/lib/i18n/i18n";
import { DEFAULT_AVERAGE_TIME_SETTINGS, loadAverageTimeSettings } from "@/lib/records/average-time";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const isMobileFormulaLayout = () => window.matchMedia(MOBILE_FORMULA_QUERY).matches;
const serverMobileFormulaLayout = () => false;
const cases = Object.entries(FORMULA_CATALOG).flatMap(([key, category]) =>
  category.items.map((item) => normalizeFormulaCase(item, key as FormulaKey)),
);

function initialPage(route?: FormulaRoute, prerender = false): FormulaPageState {
  if (!route) return prerender ? getDefaultFormulaState() : readFormulaState() ?? getDefaultFormulaState();
  const { category, item } = route;
  return { ...getDefaultFormulaState(), cat: category, activeCaseId: (item ?? FORMULA_CATALOG[category].items[0]).id };
}

export function FormulasApp() {
  const path = withoutLocale(usePathname());
  const route = formulaRoutes.get(path);
  const archiveId = useActiveArchiveId();
  const [externalRevision, setExternalRevision] = useState(0);
  useEffect(() => {
    if (!archiveId) return;
    return subscribeFormulaStorage(archiveId, () => setExternalRevision((revision) => revision + 1));
  }, [archiveId]);
  return (
    <>
      <FormulaMetadata path={path} route={route} />
      <LocalDataPage className="lf-tech-app" fallback={<FormulaWorkspace key="static" route={route} prerender />}>
        <FormulaWorkspace key={`${archiveId}:${externalRevision}`} route={route} />
      </LocalDataPage>
    </>
  );
}

function FormulaWorkspace({ route, prerender = false }: { route?: FormulaRoute; prerender?: boolean }) {
  const { locale } = useLanguage();
  const [page, setPage] = useState(() => initialPage(route, prerender));
  const [targetMethod, setTargetMethod] = useState(() =>
    prerender ? null : new URLSearchParams(window.location.search).get("method"));
  const [catalogView, setCatalogView] = useState<FormulaCatalogView>(() => prerender ? "grid" : readFormulaCatalogView());
  const [preferences, setPreferences] = useState(() => prerender ? {} : readMethodPreferences());
  const [favorites, setFavorites] = useState(() => prerender ? [] : readFavs());
  const [stats, setStats] = useState(() => prerender ? {} : readAllFormulaStats());
  const [learning, setLearning] = useState(() => prerender ? {} : readFormulaLearningStatuses());
  const [averageSettings] = useState(() => prerender ? DEFAULT_AVERAGE_TIME_SETTINGS : loadAverageTimeSettings());
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [fingerMode, setFingerMode] = useState(() => !prerender && readFingerModeEnabled());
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

  useSearchTarget(url => {
    const target = formulaRoutes.get(withoutLocale(url.pathname));
    if (prerender || !target) return false;
    const next = initialPage(target);
    window.history.replaceState({ ...window.history.state, formulaPage: page }, "");
    window.history.pushState({ formulaPage: next }, "", url);
    setPage(next);
    setTargetMethod(url.searchParams.get("method"));
    setCatalogRevision(revision => revision + 1);
    setPickerOpen(false);
    return true;
  });

  useEffect(() => {
    if (prerender) return;
    cleanupFormulaRecordSpeedData();
    function restore(event: PopStateEvent) {
      const path = withoutLocale(window.location.pathname);
      if (path !== "/formulas" && !formulaRoutes.has(path)) return;
      const restored = event.state?.formulaPage ?? initialPage(formulaRoutes.get(path));
      // Discard transient search and collapsed groups that could hide the restored selection.
      setCatalogRevision((revision) => revision + 1);
      setTargetMethod(new URLSearchParams(window.location.search).get("method"));
      setPage(restored);
      saveFormulaState(restored);
      setPickerOpen(false);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [prerender]);

  function changePage(patch: Partial<FormulaPageState>, path?: string) {
    const next = { ...page, ...patch };
    if (patch.cat && patch.cat !== "favorites") path = formulaPath(patch.cat);
    if (path) {
      setTargetMethod(null);
      const href = localizedPath(path, locale);
      if (href !== window.location.pathname + window.location.search) {
        // A category click changes the catalog only. Back must also restore the case beside it.
        window.history.replaceState({ ...window.history.state, formulaPage: page }, "");
        window.history.pushState({ formulaPage: next }, "", href);
      }
    }
    setPage(next);
    saveFormulaState(next);
  }

  const activeCase = cases.find((item) => item.id === page.activeCaseId)
    ?? cases.find((item) => item.sourceCat === page.cat) ?? cases[0];
  const active = activeCase.variants.find(method => method.key === targetMethod) ?? preferredCaseVariant(activeCase, preferences);

  function toggleCatalogView() {
    const next = catalogView === "grid" ? "list" : "grid";
    setCatalogView(next);
    saveFormulaCatalogView(next);
  }

  function selectMethod(method: FormulaVariantItem) {
    changePage({ activeCaseId: method.caseId }, formulaPath(method.sourceCat, method.caseId));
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

  const panelProps = {
    active, methods: activeCase.variants, onMethodChange: selectMethod,
    favorite: favorites.includes(active.key), onToggleFavorite: toggleFavorite,
    learningStatus: getFormulaLearningStatus(learning, active.key), onLearningStatusChange: changeLearningStatus,
  };

  return (
    <main className="fm-grid" suppressHydrationWarning={prerender}
      data-library={prerender && !route ? "" : undefined}
      data-initial-case={prerender ? active.caseId : undefined}
      data-method={prerender && activeCase.variants.length > 1 ? active.key : undefined}>
      {prerender && <script dangerouslySetInnerHTML={{ __html: formulaRestoreScript }} />}
      <FormulaPicker mobile={compact} open={pickerOpen} onClose={() => setPickerOpen(false)}>
        <FormulaCatalog
          key={catalogRevision}
          prerender={prerender}
          cases={cases}
          active={active}
          page={page}
          view={catalogView}
          onToggleView={toggleCatalogView}
          onPageChange={changePage}
          compact={compact}
          fingerMode={fingerMode}
          preferences={preferences}
          favorites={favorites}
          stats={stats}
          learning={learning}
          averageSettings={averageSettings}
          onSelect={selectMethod}
        />
      </FormulaPicker>
      {prerender && route?.item && (
        <script dangerouslySetInnerHTML={{
          __html: 'document.currentScript.parentElement.querySelector(".fm-case-row.active")?.scrollIntoView({block:"nearest"})',
        }} />
      )}
      {prerender ? (
        <div className="fm-side">
          <div className="practice-mobile-panels">
            <div className="practice-mobile-slide">
              <FormulaPanel {...panelProps}>
                <FormulaSteps algo={active.algo} showTriggers={active.sourceCat !== "triggers"} />
              </FormulaPanel>
            </div>
          </div>
        </div>
      ) : (
        <FormulaStage
          key={active.key}
          {...panelProps}
          fingerMode={fingerMode}
          onFingerModeChange={(enabled) => {
            setFingerMode(enabled);
            saveFingerModeEnabled(enabled);
          }}
          compactLayout={compact}
          shouldSolveToReset={active.sourceCat !== "triggers"}
          stats={stats}
          onStatsChange={(key, value) => setStats((old) => ({ ...old, [key]: value }))}
          averageSettings={averageSettings}
          formulaPickerOpen={pickerOpen}
          onChooseFormula={() => setPickerOpen(true)}
        />
      )}
    </main>
  );
}
