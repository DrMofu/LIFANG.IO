import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, CornerDownLeft, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/i18n/language-provider";
import type { Loaded } from "./search-button";
import { handleLocalTarget, searchBlocked } from "@/lib/search/client";
import type { Entry, Group } from "@/lib/search/types";

function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || at < 0 || text.length === query.length) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

function ResultText({ entry, query, en }: { entry: Entry; query: string; en: boolean }) {
  const { label, comparison, moveMatch, detail } = entry;
  const category = entry.group === "formula" && !entry.methods;
  const title = comparison && label ? label : entry.title + (category ? (en ? " algorithms" : " 公式集") : "");
  const source = entry.group === "tutorial" && label && !comparison && !entry.href.includes("#q=");
  return (
    <>
      <span className="gs-copy">
        <span className="gs-title">
          <Highlight text={title} query={query} />
          {moveMatch && <small>{label}</small>}
        </span>
        {moveMatch && (
          <span className="gs-moves" dir="ltr">
            {moveMatch.before && moveMatch.before + " "}
            <mark>{moveMatch.hit}</mark>
            {moveMatch.after && " " + moveMatch.after}
          </span>
        )}
        {detail && <span className="gs-note">{detail}</span>}
        {source && <span className="gs-note">{label}</span>}
      </span>
      {label && !comparison && !moveMatch && !source && <small className="gs-label">{label}</small>}
    </>
  );
}

type Section = { id: string; title: string; items: Entry[]; start: number; limit: number };
function layout(
  groups: { group: Group; items: Entry[] }[],
  query: string,
  expanded: string | undefined,
  en: boolean,
) {
  const titles = {
    formula: en ? "Algorithms" : "公式",
    tutorial: en ? "Tutorials" : "教程",
    tool: en ? "Practice & tools" : "练习与功能",
  };
  const category = /^(pll|oll|f2l|cross)$/i.test(query);
  const sections = new Map<string, Section>();
  for (const { group, items } of groups) {
    for (const entry of items) {
      const id = entry.comparison?.join("/") ?? group;
      if (expanded && id !== expanded) continue;
      if (!sections.has(id)) {
        const title = !query ? (en ? "Quick links" : "快速访问") : entry.comparison ? entry.title : titles[group];
        sections.set(id, { id, title, items: [], start: 0, limit: 0 });
      }
      sections.get(id)!.items.push(entry);
    }
  }
  const options: (Entry | string)[] = [];
  for (const section of sections.values()) {
    const { items, id } = section;
    const limit =
      expanded || !query ? items.length : category ? 1 : groups.length === 1 ? 7 : groups.length === 2 ? 3 : 2;
    section.start = options.length;
    section.limit = limit;
    options.push(...items.slice(0, limit));
    if (items.length > limit) options.push(id);
  }
  return { sections: Array.from(sections.values()), options };
}

export function SearchPanel({
  loaded,
  error,
  retry,
  close,
}: {
  loaded?: Loaded;
  error: string;
  retry: () => void;
  close: () => void;
}) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string>();
  const [cursor, setCursor] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const origin = useRef({ top: 0, index: 0 });
  const term = query.trim();
  const groups = useMemo(() => loaded?.runtime.search(loaded.data, term, locale) ?? [], [loaded, term, locale]);
  const { sections, options } = useMemo(() => layout(groups, term, expanded, en), [groups, term, expanded, en]);
  const Preview = loaded?.runtime.Preview;

  useLayoutEffect(() => {
    results.current?.scrollTo(0, expanded ? 0 : origin.current.top);
  }, [query, expanded]);

  // Mobile keyboards can cover part of the layout viewport, even with dvh.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const dialog = input.current?.closest("dialog");
    if (!viewport || !dialog) return;
    const resize = () => {
      dialog.style.setProperty("--gs-visible", viewport.height + "px");
      dialog.style.setProperty("--gs-offset", viewport.offsetTop + "px");
      dialog.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, []);

  function changeQuery(value: string) {
    origin.current = { top: 0, index: 0 };
    setQuery(value);
    setCursor(0);
    setExpanded(undefined);
    setKeyboard(false);
  }
  function activate(i: number) {
    const option = options[i];
    if (!option || searchBlocked()) return;
    if (typeof option === "string") {
      origin.current = { top: results.current?.scrollTop ?? 0, index: i };
      setExpanded(option);
      setCursor(0);
      input.current?.focus({ preventScroll: true });
      return;
    }
    close();
    if (!handleLocalTarget(option.href)) router.push(option.href);
  }
  function optionProps(i: number) {
    return {
      id: "gs-" + i,
      role: "option",
      "aria-selected": cursor === i,
      onPointerMove: (event: React.PointerEvent) => {
        if (event.pointerType === "mouse") {
          setKeyboard(false);
          setCursor(i);
        }
      },
      onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
      onClick: () => activate(i),
    };
  }
  return (
    <div className="gs-content" data-keyboard={keyboard}>
      <div className="gs-input">
        <Search size={22} aria-hidden />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="gs-results"
          aria-activedescendant={options.length ? "gs-" + cursor : undefined}
          aria-label={en ? "Search site" : "全局搜索"}
          placeholder={en ? "Search algorithms, tutorials and tools" : "搜索公式、教程和功能"}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={180}
          value={query}
          onChange={(e) => changeQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              e.preventDefault();
              activate(cursor);
            }
            if (options.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              const next = (cursor + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
              setKeyboard(true);
              setCursor(next);
              document.getElementById("gs-" + next)?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="gs-clear"
            aria-label={en ? "Clear" : "清空"}
            onClick={() => {
              changeQuery("");
              input.current?.focus();
            }}
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        )}
        <button type="button" className="gs-close" onClick={close} aria-label={en ? "Close" : "关闭"}>
          <kbd>Esc</kbd>
          <span>{en ? "Close" : "关闭"}</span>
        </button>
      </div>
      {expanded && (
        <button
          type="button"
          className="gs-back"
          onClick={() => {
            setExpanded(undefined);
            setCursor(origin.current.index);
            input.current?.focus({ preventScroll: true });
          }}
        >
          <ArrowLeft size={16} />
          {en ? "All results" : "全部结果"}
        </button>
      )}
      <div ref={results} id="gs-results" role="listbox" aria-label={en ? "Search results" : "搜索结果"}>
        {sections.map(({ id, title, items, start, limit }) => (
          <div className="gs-group" key={id} role="group" aria-label={title}>
            <div className="gs-heading" aria-hidden>
              {title}
              {expanded && <span>{items.length}</span>}
            </div>
            {items.slice(0, limit).map((entry, offset) => (
              <div key={entry.href} {...optionProps(start + offset)} className="gs-row">
                <span className="gs-icon" aria-hidden>
                  {Preview && <Preview entry={entry} />}
                </span>
                <ResultText entry={entry} query={term} en={en} />
                <CornerDownLeft className="gs-enter" size={15} aria-hidden />
              </div>
            ))}
            {items.length > limit && (
              <div
                {...optionProps(start + limit)}
                className="gs-more"
                aria-label={en ? "Show all " + title : "查看全部" + title}
              >
                {en ? "Show all" : "查看全部"}
                <ChevronRight size={14} aria-hidden />
              </div>
            )}
          </div>
        ))}
      </div>
      {!loaded ? (
        <div role="status" className="gs-status">
          {error || (en ? "Loading…" : "加载中…")}
          {error && (
            <button
              type="button"
              onClick={() => {
                input.current?.focus();
                retry();
              }}
            >
              {en ? "Retry" : "重试"}
            </button>
          )}
        </div>
      ) : (
        !options.length && (
          <div role="status" className="gs-status">
            {en ? "No results" : "没有找到相关结果"}
          </div>
        )
      )}
    </div>
  );
}
