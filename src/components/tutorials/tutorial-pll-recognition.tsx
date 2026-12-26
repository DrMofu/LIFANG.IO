"use client";

import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import type { Locale } from "@/lib/i18n/i18n";
import {
  caseLabel, descriptions, features, groups, index, searchViews, shapes, terms, type Term,
} from "@/lib/tutorials/pll-recognition";
import { CaseEntry, frontTitle, PatternTables, Reading } from "./tutorial-pll-diagrams";
import { TutorialContentsHeading, TutorialContentsList } from "./tutorial-table-of-contents";
import "@/styles/tutorial-pll.css";

const chapters = [
  { id: "reading", zh: "六格读法", en: "Reading the six stickers" },
  { id: "features", zh: "特征图解", en: "Visual glossary" },
  { id: "patterns", zh: "图案对照", en: "Pattern index" },
  ...shapes.map(shape => ({ id: "front-" + shape, zh: frontTitle(shape, "zh"), en: frontTitle(shape, "en") })),
];
const firstTable = "front-bar";
type Location = { hash: string; top?: number };
type Display = "plain" | "colors" | "code";

function Directory({ active, locale, label }: { active: string; locale: Locale; label: string }) {
  const zh = locale === "zh";
  const nav = useRef<HTMLElement>(null);
  const headings = chapters.map(chapter => ({ id: chapter.id, title: chapter[locale] }));
  useLayoutEffect(() => {
    nav.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <nav ref={nav} aria-label={label} className="pll-directory">
      <TutorialContentsList headings={headings} activeId={active} />
      <strong>{zh ? "PLL 索引" : "PLL index"}</strong>
      <div className="pll-index">
        {index.map(item => (
          <a key={item.id} href={"#" + item.id} className={active === item.id ? "is-active" : undefined}
            aria-current={active === item.id ? "location" : undefined}>
            {caseLabel(item, locale)}
          </a>
        ))}
      </div>
    </nav>
  );
}

function FilterOptions({ locale, selected, toggle, display, setDisplay }: {
  locale: Locale; selected: Term[]; toggle: (value: Term[]) => void;
  display: Display; setDisplay: (value: Display) => void;
}) {
  const zh = locale === "zh";
  return (
    <>
      {groups.map(({ zh: label, en, options, single }) => (
        <fieldset key={label}>
          <legend>{zh ? label : en}</legend>
          <div>
            {options.map(term => {
              const checked = selected.includes(term);
              const others = single ? selected.filter(id => !options.includes(id)) : selected;
              return (
                <button key={term} type="button" aria-pressed={checked}
                  onClick={() => toggle(checked ? selected.filter(id => id !== term) : [...others, term])}>
                  {terms[term][locale]}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <fieldset>
        <legend>{zh ? "贴纸标注" : "Sticker labels"}</legend>
        <div>
          {(["plain", "colors", "code"] as const).map((value, i) => (
            <button type="button" key={value} aria-pressed={value === display} onClick={() => setDisplay(value)}>
              {(zh ? ["仅颜色", "色名", "六格编码"] : ["None", "Color initials", "Six-sticker code"])[i]}
            </button>
          ))}
        </div>
        {display === "code" && <p>{zh ? "按图中配色，F 绿、R 橙、B 蓝、L 红。可直接搜索六格编码。"
          : "F is green, R orange, B blue and L red. Search any six-letter code."}</p>}
      </fieldset>
    </>
  );
}

function searchHash(query: string, filters: Term[]) {
  if (!query && !filters.length) return "";
  const params = new URLSearchParams({ q: query });
  filters.forEach(term => params.append("tag", term));
  return params.toString();
}

function readLocation(): Location {
  const fragment = window.location.hash.slice(1);
  const legacy: Record<string, string> = {
    "section-常见特征": "features", "section-common-features": "features",
    "section-pll-目录": "patterns", "section-pll-case-catalog": "patterns",
  };
  const alias = fragment.startsWith("section-") && legacy[new URLSearchParams("id=" + fragment).get("id") ?? ""];
  return { hash: alias || fragment || firstTable, top: window.history.state?.pllTop };
}

export function TutorialPllRecognition({ locale, title, contentsLabel, backLink, children }: {
  locale: Locale; title: string; contentsLabel: string; backLink: ReactNode; children: ReactNode;
}) {
  const zh = locale === "zh";
  const reader = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const options = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState<Location>({ hash: firstTable });
  const [section, setSection] = useState(firstTable);
  const [searchOpen, setSearchOpen] = useState(false);
  const [display, setDisplay] = useState<Display>("plain");
  const searching = page.hash.startsWith("q=");
  const params = new URLSearchParams(searching ? page.hash : "");
  const query = params.get("q") ?? "";
  const selected = params.getAll("tag").filter((key): key is Term => Object.hasOwn(terms, key));
  const { results, words, required, item: match } = searchViews(query, selected);
  const item = searching ? match : index.find(entry => entry.id === page.hash);
  const lookup = searching || Boolean(item);
  const active = lookup ? item?.id ?? "" : section;
  const count = new Set(results.map(view => view.id)).size;
  const summary = zh ? count + " 种情形，" + results.length + " 个视角"
    : count + (count === 1 ? " case, " : " cases, ") + results.length + (results.length === 1 ? " view" : " views");
  const searchLabel = zh ? "搜索 PLL 或特征" : "Search PLL or features";
  const placeholder = searchOpen || searching ? (zh ? "搜索" : "Search") : (zh ? searchLabel : "PLL or feature");
  const filterLabel = zh ? "更多筛选" : "More filters";
  const close = zh ? "关闭" : "Close";

  useLayoutEffect(() => {
    let frame = 0;
    function restore() {
      setPage(readLocation());
      setSearchOpen(false);
      menu.current?.close();
      options.current?.close();
    }
    function afterHistoryChange() {
      // Wait for the browser's fragment scroll before restoring a row within the section.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(restore);
    }
    restore();
    window.addEventListener("popstate", afterHistoryChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", afterHistoryChange);
    };
  }, []);

  useLayoutEffect(() => {
    const root = reader.current;
    if (!root) return;
    const target = document.getElementById(page.hash) ?? document.getElementById(firstTable);
    const inset = () => root.getBoundingClientRect().top;
    if (page.top !== undefined || lookup || !target) {
      root.scrollTop = page.top ?? 0;
    } else {
      root.scrollTop += target.getBoundingClientRect().top - inset();
    }
    if (lookup) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>(":scope > section[id]"));
    let width = root.clientWidth;
    let height = root.clientHeight;
    let anchor = sections[0];
    let offset = 0;
    const update = () => {
      if (width !== root.clientWidth || height !== root.clientHeight) return;
      const top = inset();
      const current = sections.filter(node => node.getBoundingClientRect().top <= top + 70).at(-1) ?? sections[0];
      setSection(current.id);
      anchor = current;
      if (current.getBoundingClientRect().top < top - 100) {
        const rows = current.querySelectorAll<HTMLElement>("tbody tr, .pll-feature");
        anchor = Array.from(rows).find(row => row.getBoundingClientRect().bottom > top + 50) ?? current;
      }
      offset = anchor.getBoundingClientRect().top - top;
    };
    update();
    const resize = new ResizeObserver(() => {
      if (width === root.clientWidth && height === root.clientHeight) return;
      width = root.clientWidth;
      height = root.clientHeight;
      root.scrollTop += anchor.getBoundingClientRect().top - inset() - offset;
    });
    resize.observe(root);
    root.addEventListener("scroll", update, { passive: true });
    return () => {
      resize.disconnect();
      root.removeEventListener("scroll", update);
    };
  }, [page, lookup]);

  // The article scrolls inside the site shell. Save that offset, including the exact row
  // the reader left, and keep typing in the search field to one browser history entry.
  function navigate(hash: string, replace = false, top?: number) {
    const current = { hash: lookup ? page.hash : section, top: reader.current?.scrollTop ?? 0 };
    const origin = lookup ? window.history.state?.pllOrigin : current;
    if (!replace) window.history.replaceState({ ...window.history.state, pllTop: current.top }, "");
    const state = { pllTop: top, pllOrigin: origin };
    if (replace) window.history.replaceState(state, "", "#" + hash);
    else window.history.pushState(state, "", "#" + hash);
    setPage({ hash, top });
  }

  function returnToArticle(keepInput = false) {
    const origin: Location = window.history.state?.pllOrigin ?? { hash: firstTable };
    navigate(origin.hash, true, origin.top);
    setSearchOpen(keepInput);
  }

  function search(value: string, tags = selected, keepInput = false) {
    const hash = searchHash(value, tags);
    if (hash) navigate(hash, searching);
    else if (searching) returnToArticle(keepInput);
  }

  function follow(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!anchor) return;
    event.preventDefault();
    menu.current?.close();
    setSearchOpen(false);
    navigate(anchor.hash.slice(1));
    requestAnimationFrame(() => {
      const target = document.getElementById(anchor.hash.slice(1)) ?? reader.current;
      target?.focus({ preventScroll: true });
    });
  }

  const directory = <Directory active={active} locale={locale} label={contentsLabel} />;
  const back = lookup
    ? <button type="button" className="pll-link" onClick={() => returnToArticle()}><ChevronLeft size={18} />{title}</button>
    : section === "reading" ? backLink
    : <a href="#reading" className="pll-link"><ChevronLeft size={18} />{title}</a>;
  const conflict = required.includes("bar") && required.includes("checker-6");
  return (
    <div className="tutorial-article-layout pll-guide" data-display={display} onClick={follow}>
      <aside className="tutorial-toc pll-tools ui-info-panel" data-search={searchOpen || searching}>
        <TutorialContentsHeading label={contentsLabel} />
        <div className="pll-toolbar">
          {back}
          <button type="button" aria-label={searchLabel} onClick={() => {
            setSearchOpen(true);
            requestAnimationFrame(() => input.current?.focus());
          }}><Search size={18} /></button>
        </div>
        <div className="pll-search">
          <Search size={16} aria-hidden="true" />
          <input ref={input} aria-label={searchLabel} type="search" placeholder={placeholder} value={query}
            autoComplete="off" spellCheck={false} enterKeyHint="search"
            onChange={event => search(event.target.value, selected, true)}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                event.preventDefault();
                if (searching) returnToArticle();
                setSearchOpen(false);
              }
              if (event.key === "Enter") event.currentTarget.blur();
            }} />
          {(searchOpen || searching) && <button type="button" aria-label={zh ? "清空搜索" : "Clear search"}
            onClick={() => {
              if (searching) returnToArticle();
              setSearchOpen(false);
            }}><X size={16} /></button>}
          <button className="pll-filter-trigger" type="button" aria-label={filterLabel} title={filterLabel} aria-haspopup="dialog"
            data-filtered={selected.length > 0} onClick={() => options.current?.showModal()}>
            <SlidersHorizontal size={16} />
          </button>
        </div>
        <button type="button" className="pll-menu-trigger" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
          {zh ? "目录" : "Contents"}
        </button>
        {directory}
      </aside>

      <div className="tutorial-article">
        <div className="pll-back">
          {lookup ? back : backLink}
          {!lookup && section !== "reading" && <>
            <ChevronRight size={14} aria-hidden="true" />
            <a href="#reading">{title}</a>
          </>}
        </div>
        <div className="tutorial-article-surface">
          <article ref={reader} className="pll-reader" tabIndex={-1} aria-label={title}>
            {item ? <CaseEntry item={item} locale={locale} /> : searching ? (
              <div className="pll-results">
                <h1>{zh ? "检索结果" : "Search results"}</h1>
                <p role="status">{summary}</p>
                <div className="pll-conditions">
                  {words.map((word, i) => (
                    <button type="button" key={i} aria-label={(zh ? "移除 " : "Remove ") + word}
                      onClick={() => search(words.filter((_, j) => j !== i).join(" "))}>
                      {word}<X size={14} />
                    </button>
                  ))}
                  {selected.map(term => (
                    <button type="button" key={term} aria-label={(zh ? "移除 " : "Remove ") + terms[term][locale]}
                      onClick={() => search(query, selected.filter(id => id !== term))}>
                      {terms[term][locale]}<X size={14} />
                    </button>
                  ))}
                </div>
                {features.filter(id => required.includes(id)).map(id => (
                  <p key={id}><strong>{terms[id][locale]}</strong>　{descriptions[id][locale]}</p>
                ))}
                {results.length > 0 ? <PatternTables rows={results} locale={locale} /> :
                  <p>{conflict ? (zh ? "六格交替时没有连续同色格，无法同时出现整条。" : "A six-sticker checkerboard has no adjacent matches, so it cannot contain a bar.")
                    : (zh ? "没有匹配的视角。可以移除一个条件，或搜索 PLL 名称。" : "No matching views. Remove a filter or search by PLL name.")}</p>}
              </div>
            ) : (
              <>
                <Reading locale={locale} title={title}>{children}</Reading>
                <PatternTables locale={locale} />
              </>
            )}
          </article>
        </div>
      </div>

      <dialog className="pll-dialog" ref={menu} aria-label={zh ? "目录" : "Contents"}
        onClick={e => { if (e.target === e.currentTarget) menu.current?.close(); }}>
        <div>
          <div className="pll-split">
            {backLink}
            <button type="button" aria-label={close} onClick={() => menu.current?.close()}><X size={20} /></button>
          </div>
          <div className="tutorial-toc">
            <TutorialContentsHeading label={contentsLabel} />
            {directory}
          </div>
        </div>
      </dialog>
      <dialog className="pll-dialog" ref={options} aria-label={filterLabel}
        onClick={e => { if (e.target === e.currentTarget) options.current?.close(); }}>
        <div>
          <div className="pll-split">
            <strong>{filterLabel}</strong>
            <button type="button" aria-label={close} onClick={() => options.current?.close()}><X size={20} /></button>
          </div>
          <FilterOptions locale={locale} selected={selected} display={display} setDisplay={setDisplay}
            toggle={tags => search(query, tags)} />
          <div className="pll-split">
            <button type="button" onClick={() => search("", [])}>{zh ? "清空条件" : "Clear all"}</button>
            <button type="button" className="pll-done" onClick={() => options.current?.close()}>{summary}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
