"use client";

import { useEffectEvent, useLayoutEffect } from "react";

// An active solve can also start from a Bluetooth event while search is open.
const blockers = new Set<symbol>();
export function searchBlocked() {
  return blockers.size > 0;
}

export function useSearchGuard(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const key = Symbol();
    blockers.add(key);
    document.querySelectorAll<HTMLDialogElement>("dialog.global-search[open], dialog.account-dialog[open]").forEach(dialog => dialog.close());
    return () => {
      blockers.delete(key);
    };
  }, [active]);
}

// State-driven pages can handle their own same-page links without unmounting
// the cube. Cross-page navigation stays with the Next router.
const targetEvent = "lifang:search-target";
export function handleLocalTarget(href: string) {
  const event = new CustomEvent(targetEvent, { detail: new URL(href, location.origin), cancelable: true });
  return !window.dispatchEvent(event);
}

export function useSearchTarget(handle: (url: URL) => boolean) {
  const apply = useEffectEvent(handle);
  useLayoutEffect(() => {
    function receive(event: Event) {
      if (apply((event as CustomEvent<URL>).detail)) event.preventDefault();
    }
    window.addEventListener(targetEvent, receive);
    return () => window.removeEventListener(targetEvent, receive);
  }, []);
}

export function clearSearchParam(name: string) {
  const url = new URL(location.href);
  if (!url.searchParams.has(name)) return;
  url.searchParams.delete(name);
  history.replaceState({ ...history.state }, "", url);
}

export function useSearchParam(name: string, select: (value: string | null) => void) {
  const restore = useEffectEvent(() => {
    if (!searchBlocked()) select(new URLSearchParams(location.search).get(name));
  });
  useLayoutEffect(() => {
    const path = location.pathname;
    if (new URLSearchParams(location.search).has(name)) restore();
    function pop() {
      if (location.pathname === path) restore();
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [name]);
  useSearchTarget((url) => {
    if (url.pathname !== location.pathname || !url.searchParams.has(name)) return false;
    if (url.href !== location.href) history.pushState({}, "", url);
    select(url.searchParams.get(name));
    return true;
  });
}
