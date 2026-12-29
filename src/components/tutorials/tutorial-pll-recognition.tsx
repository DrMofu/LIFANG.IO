"use client";

import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePllNavigation, type Display, type ReadingPosition as Location } from "./tutorial-pll-navigation";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import {
  descriptions, features, groups, index, pllCasePath, pllGuidePath, searchViews, shapes, terms, type Term,
} from "@/lib/tutorials/pll-recognition";
import { PllText } from "./tutorial-pll-tags";
import { CaseEntry, frontTitle, patternChip, PatternTables, PllCaseLink, Reading } from "./tutorial-pll-diagrams";
import { TutorialContentsHeading, TutorialContentsList } from "./tutorial-table-of-contents";
import "@/styles/tutorial-pll.css";

const chapters = [
  { id: "reading", zh: "六格读法", en: "Reading the six stickers" },
  { id: "features", zh: "特征图解", en: "Visual glossary" },
  { id: "patterns", zh: "图案对照", en: "Pattern index" },
  ...shapes.map(shape => ({ id: "front-" + shape, zh: frontTitle(shape, "zh"), en: frontTitle(shape, "en") })),
];
const firstChapter = chapters[0].id;

function Directory({ active, locale, label, basePath }: { basePath?: string; active: string; locale: Locale; label: string }) {
  const zh = locale === "zh";
  const nav = useRef<HTMLElement>(null);
  const headings = chapters.map(chapter => ({ id: chapter.id, title: chapter[locale] }));
  useLayoutEffect(() => {
    nav.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <nav ref={nav} aria-label={label} className="pll-directory">
      <TutorialContentsList basePath={basePath} headings={headings} activeId={active} />
      <strong>{zh ? "PLL 索引" : "PLL index"}</strong>
      <div className="pll-index">
        {index.map(item => (
          <PllCaseLink key={item.id} item={item} locale={locale} active={active === item.id} />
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
                  <span><PllText>{terms[term][locale]}</PllText></span>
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
  return { hash: fragment || firstChapter, top: window.history.state?.pllTop };
}

export function TutorialPllRecognition({ caseId, locale, title, contentsLabel, backLink, children }: {
  caseId?: string; locale: Locale; title: string; contentsLabel: string; backLink: ReactNode; children: ReactNode;
}) {
  const zh = locale === "zh";
  const reader = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const options = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState<Location>({ hash: firstChapter });
  const [section, setSection] = useState(firstChapter);
  const [searchOpen, setSearchOpen] = useState(false);
  const { display, setDisplay, origin, setOrigin, pendingRef } = usePllNavigation();
  const router = useRouter();
  const guide = localizedPath(pllGuidePath, locale);
  const searching = page.hash.startsWith("q=");
  const params = new URLSearchParams(searching ? page.hash : "");
  const query = params.get("q") ?? "";
  const selected = params.getAll("tag").filter((key): key is Term => Object.hasOwn(terms, key));
  const { results, words, required, item: match } = searchViews(query, selected);
  const item = searching ? match : index.find(entry => entry.id === caseId);
  const lookup = searching || Boolean(item);
  const active = lookup ? item?.id ?? "" : section;
  const count = new Set(results.filter(view => view.id !== "pll-skip").map(view => view.id)).size;
  const cases = zh ? count + " 个 PLL 条目，" : count + (count === 1 ? " case, " : " cases, ");
  const summary = (count ? cases : "") + results.length + (zh ? " 种情形" : results.length === 1 ? " view" : " views");
  const searchLabel = zh ? "搜索 PLL 或特征" : "Search PLLs or features";
  const placeholder = searchOpen || searching ? (zh ? "搜索" : "Search") : (zh ? searchLabel : "PLL or feature");
  const filterLabel = zh ? "更多筛选" : "More filters";
  const close = zh ? "关闭" : "Close";

  useLayoutEffect(() => {
    let frame = 0;
    function restore() {
      if (!caseId && pendingRef.current) {
        const { top, searchOrigin } = pendingRef.current;
        window.history.replaceState({ ...window.history.state, pllTop: top, pllOrigin: searchOrigin }, "");
        pendingRef.current = null;
      }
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
  }, [caseId, pendingRef]);

  useLayoutEffect(() => {
    const article = reader.current;
    const root = article?.closest<HTMLElement>(".tutorial-scroll");
    if (!article || !root) return;
    const sections = Array.from(article.querySelectorAll<HTMLElement>(":scope > section[id]"));
    const target = sections.find(node => node.id === page.hash);
    if (page.top !== undefined || !target || target === sections[0]) {
      root.scrollTop = page.top ?? 0;
    } else {
      target.scrollIntoView({ block: "start" });
    }
    // On route changes the router may scroll to the chapter after the first layout.
    const savedTop = page.top;
    const frame = savedTop === undefined ? 0 : requestAnimationFrame(() => { root.scrollTop = savedTop; });
    if (!sections.length) return () => cancelAnimationFrame(frame);
    const inset = () => root.getBoundingClientRect().top + parseFloat(getComputedStyle(article).scrollMarginTop);
    let top = inset();
    let width = root.clientWidth;
    let height = root.clientHeight;
    let anchor = sections[0];
    let offset = 0;
    const update = () => {
      if (width !== root.clientWidth || height !== root.clientHeight) return;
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
      top = inset();
      if (root.scrollTop) root.scrollTop += anchor.getBoundingClientRect().top - top - offset;
      update();
    });
    resize.observe(root);
    root.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      root.removeEventListener("scroll", update);
    };
  }, [page]);

  // The article scrolls inside the site shell. Save that offset, including the exact row
  // the reader left, and keep typing in the search field to one browser history entry.
  function navigate(hash: string, replace = false, top?: number) {
    const root = reader.current?.closest<HTMLElement>(".tutorial-scroll");
    const current = { hash: lookup ? page.hash : section, top: root?.scrollTop ?? 0 };
    const origin = searching ? window.history.state?.pllOrigin : current;
    if (!replace) window.history.replaceState({ ...window.history.state, pllTop: current.top }, "");
    const state = { pllTop: top, pllOrigin: origin };
    if (replace) window.history.replaceState(state, "", "#" + hash);
    else window.history.pushState(state, "", "#" + hash);
    setPage({ hash, top });
  }

  function returnToArticle(keepInput = false) {
    const origin: Location = window.history.state?.pllOrigin ?? { hash: firstChapter };
    navigate(origin.hash, true, origin.top);
    setSearchOpen(keepInput);
  }

  function search(value: string, tags = selected, keepInput = false) {
    const hash = searchHash(value, tags);
    if (hash) navigate(hash, searching);
    else if (searching) returnToArticle(keepInput);
  }

  function savePosition() {
    const top = reader.current?.closest(".tutorial-scroll")?.scrollTop ?? 0;
    window.history.replaceState({ ...window.history.state, pllTop: top }, "");
    if (!caseId) setOrigin({
      hash: window.location.hash.slice(1), top,
      searchOrigin: searching ? window.history.state?.pllOrigin : undefined,
    });
    menu.current?.close();
  }

  function openCase(path: string) {
    savePosition();
    if (window.location.pathname === path) {
      window.history.replaceState({ ...window.history.state, pllTop: 0 }, "", path);
      setPage({ hash: firstChapter });
      setSearchOpen(false);
    } else {
      router.push(path, { scroll: false });
    }
  }

  function follow(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!anchor || anchor.origin !== window.location.origin) return;
    if (anchor.pathname.startsWith(guide + "/") && !anchor.hash) {
      if (anchor.pathname === window.location.pathname) {
        event.preventDefault();
        openCase(anchor.pathname);
      } else {
        savePosition();
      }
      return;
    }
    if (caseId && anchor.pathname === guide && anchor.hash && anchor.closest(".pll-directory")) {
      event.preventDefault();
      menu.current?.close();
      router.push(guide + anchor.hash, { scroll: false });
      return;
    }
    if (!anchor.getAttribute("href")?.startsWith("#")) return;
    event.preventDefault();
    menu.current?.close();
    setSearchOpen(false);
    navigate(anchor.hash.slice(1));
    requestAnimationFrame(() => {
      const target = document.getElementById(anchor.hash.slice(1)) ?? reader.current;
      target?.focus({ preventScroll: true });
    });
  }

  const directory = <Directory basePath={caseId ? guide : undefined} active={active} locale={locale} label={contentsLabel} />;
  const back = searching
    ? <button type="button" className="pll-link" onClick={() => returnToArticle()}><ChevronLeft size={18} />{title}</button>
    : caseId ? <Link className="pll-link" href={guide + (origin?.hash ? "#" + origin.hash : "")}
        scroll={false} onNavigate={() => { pendingRef.current = origin; }}><ChevronLeft size={18} />{title}</Link>
    : section === firstChapter ? backLink
    : <a href="#reading" className="pll-link"><ChevronLeft size={18} />{title}</a>;
  const conflict = required.includes("bar") && required.includes("checker-6");
  return (
    <div className="tutorial-article-layout pll-guide" data-display={display} onClickCapture={follow}>
      <aside className="tutorial-toc pll-tools ui-info-panel" data-search={searchOpen || searching}
        data-pinned={lookup || section !== firstChapter}>
        <TutorialContentsHeading label={contentsLabel} />
        <div className="pll-toolbar">
          {back}
          <button type="button" aria-label={searchLabel} onClick={() => {
            setSearchOpen(true);
            requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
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
              if (event.key === "Enter") {
                event.currentTarget.blur();
                if (match) openCase(localizedPath(pllCasePath(match.id), locale));
              }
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
        </div>
        <div className="tutorial-article-surface">
          <article ref={reader} className="pll-reader" tabIndex={-1} aria-label={title}>
            {item ? <CaseEntry item={item} locale={locale} /> : searching ? (
              <div className="pll-results">
                <h1>{zh ? "检索结果" : "Search results"}</h1>
                <p role="status">{summary}</p>
                <div className="pll-conditions">
                  {words.map((word, i) => {
                    const label = zh ? word : patternChip(word);
                    return (
                      <button type="button" key={i} aria-label={(zh ? "移除 " : "Remove ") + label}
                        onClick={() => search(words.filter((_, j) => j !== i).join(" "))}>
                        <span><PllText>{label}</PllText></span><X size={14} />
                      </button>
                    );
                  })}
                  {selected.map(term => (
                    <button type="button" key={term} aria-label={(zh ? "移除 " : "Remove ") + terms[term][locale]}
                      onClick={() => search(query, selected.filter(id => id !== term))}>
                      <span><PllText>{terms[term][locale]}</PllText></span><X size={14} />
                    </button>
                  ))}
                </div>
                {features.filter(id => required.includes(id)).map(id => (
                  <p key={id}><strong><PllText>{terms[id][locale]}</PllText></strong>　{descriptions[id][locale]}</p>
                ))}
                {results.length > 0 ? <PatternTables rows={results} locale={locale} /> :
                  <p><PllText>{conflict ? (zh ? "六格棋盘中相邻的颜色不同，无法同时出现三格同色。" : "A 6-sticker checkerboard alternates throughout, so it cannot contain a 3×1 block.")
                    : (zh ? "没有匹配的情形。可以移除一个条件，或搜索 PLL 名称。" : "No matching views. Remove a filter or search by PLL name.")}</PllText></p>}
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
