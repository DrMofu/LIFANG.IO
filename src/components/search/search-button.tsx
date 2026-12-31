"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/i18n/language-provider";
import { useNotification } from "@/components/notifications/notification-provider";
import { searchBlocked } from "@/lib/search/client";
import type { Locale } from "@/lib/i18n/i18n";
import type { SearchIndex } from "@/lib/search/types";
import { SearchPanel } from "./search-panel";
import "@/styles/search.css";

type Runtime = typeof import("./search-runtime");
export type Loaded = { runtime: Runtime; data: ReturnType<Runtime["prepare"]>; time: number };
const cache = new Map<Locale, Loaded>();
const pending = new Map<Locale, Promise<Loaded>>();
const incompatible = new Error("Incompatible index");

function load(locale: Locale) {
  const previous = cache.get(locale);
  if (process.env.NODE_ENV === "production" && previous && Date.now() - previous.time < 30 * 60_000)
    return Promise.resolve(previous);
  const job = pending.get(locale);
  if (job) return job;
  const request = Promise.all([
    import("./search-runtime"),
    fetch("/search/index." + locale + ".json").then(async (res) => {
      if (!res.ok) throw Error("Search unavailable");
      const index: SearchIndex = await res.json();
      if (index.schemaVersion !== 1) throw incompatible;
      if (
        !Array.isArray(index.entries) ||
        index.entries.some(
          (e) => typeof e.title !== "string" || typeof e.href !== "string" || !/^\/(?![\/\\])/.test(e.href),
        )
      )
        throw Error("Invalid index");
      return index;
    }),
  ])
    .then(([module, index]) => {
      const loaded = { runtime: module, data: module.prepare(index), time: Date.now() };
      cache.set(locale, loaded);
      return loaded;
    })
    .catch((error) => {
      if (previous && error !== incompatible) return previous;
      throw error;
    })
    .finally(() => pending.delete(locale));
  pending.set(locale, request);
  return request;
}

export function SearchButton() {
  const { locale } = useLanguage();
  const en = locale === "en";
  const label = en ? "Search site" : "全局搜索";
  const { notify } = useNotification();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded>();
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const generation = useRef(0);
  const attachDialog = useCallback((node: HTMLDialogElement | null) => {
    dialog.current = node;
    if (node && !node.open) node.showModal();
  }, []);
  function start() {
    const current = ++generation.current;
    setError("");
    load(locale).then(
      (value) => {
        if (current === generation.current) setLoaded(value);
      },
      (reason) => {
        if (current === generation.current)
          setError(
            reason === incompatible
              ? en
                ? "Refresh to update search"
                : "请刷新页面以更新搜索"
              : en
                ? "Search unavailable"
                : "搜索暂时不可用",
          );
      },
    );
  }
  function show() {
    if (open || document.querySelector("dialog[open], [role=dialog][aria-modal=true]")) return;
    if (searchBlocked()) {
      notify("warning", en ? "Finish your attempt before searching" : "请先结束当前练习再搜索", "search-busy");
      return;
    }
    setLoaded(undefined);
    setOpen(true);
    start();
  }
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.shiftKey ||
      !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== "k"
    )
      return;
    event.preventDefault();
    if (!event.repeat) show();
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <button
        className="ghost-link search-trigger"
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        data-tooltip={label + "  ⌘ / Ctrl K"}
        onClick={show}
      >
        <Search size={19} aria-hidden />
      </button>
      {open &&
        createPortal(
          <dialog
            ref={attachDialog}
            className="global-search"
            aria-label={label}
            onClose={() => {
              generation.current++;
              setOpen(false);
              setLoaded(undefined);
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) e.currentTarget.close();
            }}
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
          >
            <SearchPanel loaded={loaded} close={() => dialog.current?.close()} error={error} retry={start} />
          </dialog>,
          document.body,
        )}
    </>
  );
}
