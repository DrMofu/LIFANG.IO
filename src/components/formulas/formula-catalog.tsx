"use client";

import { ChevronDown, LayoutGrid, List, Search } from "lucide-react";
import Image from "next/image";
import { memo, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { FormulaCubeImage, FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { FormulaFilters, hasFormulaFilters, resetFilters } from "@/components/formulas/formula-filters";
import { FormulaLearningTag } from "@/components/formulas/formula-learning-tag";
import { FormulaPreview, useFormulaPreview, type FormulaPreviewData } from "@/components/formulas/formula-preview";
import { useLanguage } from "@/components/i18n/language-provider";
import { isFormulaTextEntryTarget } from "@/lib/browser/keyboard-shortcuts";
import { getFaceHexColors } from "@/lib/cube/cube-appearance";
import {
  getFormulaCasePreviewFacelets, preferredCaseVariant, usesTopViewFormulaImage,
  type FormulaCaseItem, type FormulaVariantItem, type FormulaViewKey,
} from "@/lib/formulas/formula-case-model";
import { getFormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import { readCatalogStatusVisible, saveCatalogStatusVisible, type FormulaCatalogView, type FormulaPageState } from "@/lib/formulas/formula-preferences";
import { formulaPath } from "@/lib/formulas/formula-routes";
import { localizedPath } from "@/lib/i18n/i18n";
import { FORMULAS, OLL_SHAPES, OLL_SHAPE_LABELS, type FormulaKey, type OllShape } from "@/lib/formulas/formulas-data";

// A new selection changes the row highlight, not the other diagrams.
const CatalogCubeImage = memo(FormulaCubeImage);
const CatalogTopViewImage = memo(FormulaTopViewImage);

const categories = [...Object.keys(FORMULAS) as FormulaKey[], "favorites"] as const;
const shapes = Array.from(new Set<OllShape>(["dot", "fish", "line", ...OLL_SHAPES]));

function activateLink(event: MouseEvent<HTMLAnchorElement>, select: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  select();
}

function handleLinkKey(event: ReactKeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== " ") return;
  event.preventDefault();
  if (!event.repeat) event.currentTarget.click();
}

function groupCases(items: FormulaCaseItem[], cat: FormulaViewKey) {
  if (cat === "oll") {
    return shapes.map((shape) => ({
      label: OLL_SHAPE_LABELS[shape],
      items: items.filter((item) => item.shape === shape),
    })).filter((group) => group.items.length);
  }
  if (cat === "triggers") {
    return FORMULAS.triggers.items.map((group) => ({
      label: group.name,
      items: items.filter((item) => item.triggerGroup?.id === group.id),
    })).filter((group) => group.items.length);
  }
  if (cat === "favorites") {
    return Object.entries(FORMULAS).map(([key, category]) => ({
      label: category.name,
      items: items.filter((item) => item.sourceCat === key),
    })).filter((group) => group.items.length);
  }
  return [{ label: "", items }];
}

// Parentheses group moves visually. Case distinguishes wide and single-layer turns.
function searchMoves(text: string) {
  return text.replace(/[\s()（）]/g, "").replace(/[’‘′]/g, "'");
}

type CatalogProps = FormulaPreviewData & {
  prerender: boolean;
  cases: FormulaCaseItem[];
  active: FormulaVariantItem;
  page: FormulaPageState;
  view: FormulaCatalogView;
  onToggleView(): void;
  onPageChange(patch: Partial<FormulaPageState>): void;
  compact: boolean;
  fingerMode: boolean;
  preferences: Record<string, string>;
  favorites: string[];
};

export function FormulaCatalog({
  prerender, cases, active, page, view, onToggleView, onPageChange, compact, fingerMode, preferences, favorites, stats, learning, averageSettings, onSelect,
}: CatalogProps) {
  const { t, locale } = useLanguage();
  const { orientation, faceColors } = useCubeAppearance();
  const topColors = useMemo(() => getFaceHexColors(orientation, "cubing-js"), [orientation]);
  const [search, setSearch] = useState("");
  const [showStatus, setShowStatus] = useState(() => prerender || readCatalogStatusVisible());
  const listView = view === "list";
  // In the desktop fingertrick player Space controls playback. Enter still activates links.
  const onLinkKeyDown = fingerMode && !compact ? undefined : handleLinkKey;
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const hover = useFormulaPreview(!prerender && !compact);
  const { cat, statusFilter, showFavOnly, ollShapeFilter } = page;
  const groups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const moves = searchMoves(search);
    const favoriteOnly = cat === "favorites" || showFavOnly;
    const items = cases.flatMap((item) => {
      if (cat !== "favorites" && item.sourceCat !== cat) return [];
      if (cat === "oll" && ollShapeFilter !== "all" && item.shape !== ollShapeFilter) return [];
      const matches = item.name.toLowerCase().includes(query) || t(item.name).toLowerCase().includes(query)
        || item.triggerGroup?.name.toLowerCase().includes(query);
      const variants = item.variants.filter((variant) =>
        (!favoriteOnly || favorites.includes(variant.key)) &&
        (statusFilter === "all" || getFormulaLearningStatus(learning, variant.key) === statusFilter) &&
        (matches || (moves && searchMoves(variant.algo).includes(moves)) ||
          [variant.name, variant.description].some((part) =>
            part && (part.toLowerCase().includes(query) || t(part).toLowerCase().includes(query)))),
      );
      if (!variants.length) return [];
      // Apply preferences only within the matching methods, prioritizing complete algorithms.
      const exact = moves ? variants.filter((variant) => searchMoves(variant.algo) === moves) : [];
      return [{ ...item, variants: exact.length ? exact : variants }];
    });
    const groups = items.length ? groupCases(items, cat) : [];
    if (moves) {
      const exact = (item: FormulaCaseItem) => searchMoves(item.variants[0].algo) === moves;
      for (const group of groups) group.items.sort((a, b) => Number(exact(b)) - Number(exact(a)));
      groups.sort((a, b) => Number(exact(b.items[0])) - Number(exact(a.items[0])));
    }
    return groups;
  }, [cases, cat, favorites, learning, ollShapeFilter, search, showFavOnly, statusFilter, t]);

  function select(method: FormulaVariantItem) {
    hover.close();
    onSelect(method);
  }

  function choose(item: FormulaCaseItem) {
    select(preferredCaseVariant(item, preferences));
  }

  function resetList() {
    hover.close();
    list.current?.scrollTo(0, 0);
    setCollapsed([]);
  }

  function changePage(patch: Partial<FormulaPageState>) {
    resetList();
    if (patch.cat) setSearch("");
    onPageChange(patch);
  }

  useLayoutEffect(() => {
    if (prerender) return;
    const current = list.current?.querySelector<HTMLElement>(".fm-case-row.active");
    current?.scrollIntoView({ block: "nearest" });
    list.current?.closest(".fm-left")?.querySelector(".fm-category-tab.active")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [cat, listView, prerender]);

  const navigate = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
        isFormulaTextEntryTarget(event.target) || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    const visible = groups.filter((group) => !collapsed.includes(group.label)).flatMap((group) => group.items);
    const methods = visible.flatMap((item) => item.variants);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const index = methods.findIndex((entry) => entry.key === active.key);
    const next = methods[index < 0 ? (direction > 0 ? 0 : methods.length - 1) : index + direction];
    if (!next) return;
    event.preventDefault();
    select(next);
    list.current?.querySelector(`[data-case-id="${CSS.escape(next.caseId)}"]`)?.scrollIntoView({ block: "nearest" });
  });

  useEffect(() => {
    if (prerender || compact) return;
    const handle = (event: KeyboardEvent) => navigate(event);
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [compact, prerender]);

  const viewLabel = t(listView ? "formulaCatalog.grid" : "formulaCatalog.list");
  const placeholder = t("formulaCatalog.search");
  return (
    <section className="fm-left practice-card ui-info-panel">
      <div className="fm-category-tabs" role="group" aria-label={t("公式类别")}>
        {categories.map((key) => {
          const className = `fm-category-tab${cat === key ? " active" : ""}`;
          const chooseCategory = () => changePage({ cat: key, showFavOnly: key !== "favorites" && showFavOnly });
          return key === "favorites" ? (
            <button key={key} type="button" className={className} aria-pressed={cat === key} onClick={chooseCategory}>
              {t("收藏")}
            </button>
          ) : (
            <a key={key} href={localizedPath(formulaPath(key), locale)} className={className}
              aria-current={cat === key ? "true" : undefined} onKeyDown={onLinkKeyDown}
              onClick={(event) => activateLink(event, chooseCategory)}>
              {t(FORMULAS[key].name)}
            </a>
          );
        })}
      </div>
      <div className="fm-search">
        <label>
          <Search size={17} aria-hidden />
          <input type="search" aria-label={placeholder} placeholder={compact ? t("formulaCatalog.searchCompact") : placeholder} value={search}
            onChange={(event) => { resetList(); setSearch(event.target.value); }}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing && groups.length) choose(groups[0].items[0]); }} />
        </label>
        <FormulaFilters page={page} onChange={changePage} showStatus={showStatus}
          onShowStatusChange={(visible) => {
            setShowStatus(visible);
            saveCatalogStatusVisible(visible);
          }} />
        <button type="button" className="fm-tool" aria-label={viewLabel} data-tooltip={viewLabel}
          onClick={() => { hover.close(); onToggleView(); }}>
          {listView ? <LayoutGrid size={19} aria-hidden /> : <List size={20} aria-hidden />}
        </button>
      </div>
      <div className={`fm-list${listView ? " is-list" : ""}`} ref={list} onScroll={hover.close}>
        {!groups.length && (
          <div className="fm-empty">
            {t(cat === "favorites" && !favorites.length ? "还没有收藏公式" : "无匹配结果")}
            {(search || hasFormulaFilters(page)) && (
              <button type="button" className="ui-setting-action" onClick={() => { setSearch(""); changePage(resetFilters); }}>
                {t("formulaCatalog.clear")}
              </button>
            )}
          </div>
        )}
        {groups.map(({ label, items }) => {
          const hidden = collapsed.includes(label);
          return (
            <div key={label} className="fm-group">
              {label && (
                <button type="button" className="fm-group-title" aria-expanded={!hidden}
                  onClick={() => { hover.close(); setCollapsed(hidden ? collapsed.filter((key) => key !== label) : [...collapsed, label]); }}>
                  {t(label)} <span>{items.length}</span><ChevronDown size={17} aria-hidden />
                </button>
              )}
              {!hidden && <div className="fm-tiles">
                {items.map((item) => {
                  const facelets = getFormulaCasePreviewFacelets(item);
                  const status = getFormulaLearningStatus(learning, preferredCaseVariant(item, preferences).key);
                  const selected = active.caseId === item.id;
                  const preview = hover.preview === item.id;
                  return (
                    <div className="fm-case" key={item.id}
                      onPointerEnter={(event) => {
                        if (!compact && event.pointerType === "mouse") hover.schedule(item.id, 150);
                      }}
                      onPointerMove={(event) => {
                        // Keep the original menu while crossing intervening thumbnails on the way to it.
                        if (hover.preview && !preview && event.movementX > 0) hover.schedule(item.id, 220);
                      }}
                      onPointerLeave={() => hover.schedule(null, 250)}
                      onBlur={(event) => { if (preview && !event.currentTarget.contains(event.relatedTarget)) hover.close(); }}>
                      <a href={localizedPath(formulaPath(item.sourceCat, item.id), locale)} className={`fm-case-row${selected ? " active" : ""}`}
                        aria-current={selected ? "page" : undefined} aria-expanded={compact ? undefined : preview} data-case-id={item.id}
                        onFocus={(event) => { if (!compact && event.target.matches(":focus-visible")) hover.schedule(item.id, 0); }}
                        onKeyDown={onLinkKeyDown} onClick={(event) => activateLink(event, () => choose(item))}>
                        {prerender && (facelets || item.image) ? (
                          <span className="fmr-img" />
                        ) : usesTopViewFormulaImage(item.sourceCat) && facelets ? (
                          <CatalogTopViewImage facelets={facelets} faceColors={topColors} arrows={item.arrows} className="fmr-img" transparentBackground />
                        ) : item.image ? (
                          <Image className="fmr-img" src={item.image} alt="" width={56} height={56} />
                        ) : facelets ? (
                          <CatalogCubeImage facelets={facelets} faceColors={faceColors} className="fmr-img" />
                        ) : (
                          <span className="fm-trigger">{item.variants[0].algo}</span>
                        )}
                        <span className="fm-case-label">
                          <span>{t(item.name)}</span>
                          {prerender ? <span className="fm-status-space" /> : showStatus && <FormulaLearningTag status={status} iconOnly={!listView} />}
                        </span>
                      </a>
                      {preview && <FormulaPreview item={item} stats={stats} learning={learning} averageSettings={averageSettings} onSelect={select} />}
                    </div>
                  );
                })}
              </div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
