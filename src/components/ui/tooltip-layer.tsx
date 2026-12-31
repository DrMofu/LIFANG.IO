"use client";

import { useEffect, useRef } from "react";

export function TooltipLayer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tip = ref.current!;
    let anchor: Element | null = null;
    let tapped: HTMLElement | null = null;
    let tapTarget: HTMLElement | null = null;
    let cursor: { x: number; y: number; width: number; height: number } | null = null;
    let timer: number | undefined;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };

    function hide() {
      if (!anchor) return;
      window.clearTimeout(timer);
      if (anchor.getAttribute("aria-describedby") === tip.id) anchor.removeAttribute("aria-describedby");
      anchor = null;
      cursor = null;
      tapped?.blur();
      tapped = null;
      tip.hidePopover?.();
      tip.hidden = true;
    }

    function positionAtCursor() {
      if (!cursor) return;
      const { x, y, width, height } = cursor;
      const left = x + 14 + width <= document.documentElement.clientWidth - 8 ? x + 14 : x - width - 14;
      const top = y + 18 + height <= innerHeight - 8 ? y + 18 : y - height - 12;
      tip.style.left = Math.max(8, left) + "px";
      tip.style.top = Math.max(8, top) + "px";
    }

    function show(target: Element) {
      const label = target.getAttribute("data-tooltip");
      if (!label || !target.getClientRects().length || target.matches('[aria-expanded="true"]')) return hide();
      const detail = target.getAttribute("data-tooltip-detail");
      tip.textContent = label;
      if (detail) {
        const line = document.createElement("span");
        line.textContent = detail;
        tip.append(line);
      }
      tip.hidden = false;
      tip.showPopover?.();
      if (!target.hasAttribute("aria-describedby") && target.getAttribute("aria-label") !== label) {
        target.setAttribute("aria-describedby", tip.id);
      }
      const { width, height } = tip.getBoundingClientRect();
      if (cursor) {
        tip.dataset.side = "cursor";
        cursor.width = width;
        cursor.height = height;
        return positionAtCursor();
      }
      const rect = target.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const left = Math.max(8, Math.min(center - width / 2, document.documentElement.clientWidth - width - 8));
      // Keep chart labels visible while the arrow tracks individual bins.
      const bounds = target.closest("[data-tooltip-bounds]")?.getBoundingClientRect() ?? rect;
      const preferBelow = target.getAttribute("data-tooltip-placement") === "bottom";
      const above = bounds.top >= height + 18 && (!preferBelow || bounds.bottom + height + 18 > innerHeight);
      tip.dataset.side = above ? "top" : "bottom";
      tip.style.left = left + "px";
      tip.style.top = (above ? bounds.top - height - 10 : Math.min(bounds.bottom + 10, innerHeight - height - 8)) + "px";
      tip.style.setProperty("--tip-anchor", (center - left) + "px");
    }

    function enter(event: PointerEvent | FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const pointer = "pointerType" in event;
      if (pointer ? event.pointerType === "touch" || event.buttons : !event.target.matches(":focus-visible")) return;
      const target = event.target.closest("[data-tooltip]");
      if (!target || anchor === target || tapTarget === target) return;
      const adjacent = anchor?.hasAttribute("data-tooltip-detail") && !tip.hidden && target.hasAttribute("data-tooltip-detail");
      hide();
      anchor = target;
      if (pointer && event.pointerType === "mouse" && target.hasAttribute("data-tooltip-cursor")) {
        cursor = { x: event.clientX, y: event.clientY, width: 0, height: 0 };
      }
      timer = window.setTimeout(() => show(target), adjacent ? 0 : pointer ? 380 : 120);
    }

    document.addEventListener("pointerover", enter, options);
    document.addEventListener("pointermove", event => {
      if (!cursor || event.pointerType !== "mouse") return;
      cursor.x = event.clientX;
      cursor.y = event.clientY;
      if (!tip.hidden) positionAtCursor();
    }, options);
    document.addEventListener("pointerout", event => {
      if (!anchor || tapped || (event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-tooltip]"))) return;
      hide();
    }, options);
    document.addEventListener("focusin", enter, options);
    document.addEventListener("focusout", hide, options);
    // Wait for a completed tap so a scroll starting on a label never opens it.
    document.addEventListener("pointerdown", event => {
      tapTarget = event.pointerType === "touch" && event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-tooltip-tap]") : null;
      if (!tapped || tapped !== tapTarget) hide();
    }, options);
    document.addEventListener("pointercancel", () => { tapTarget = null; }, options);
    document.addEventListener("click", event => {
      const target = tapTarget;
      tapTarget = null;
      if (!target || !(event.target instanceof Node) || !target.contains(event.target)) return;
      if (tapped === target) return hide();
      hide();
      anchor = tapped = target;
      target.focus({ preventScroll: true });
      show(target);
    }, options);
    document.addEventListener("keydown", event => { if (event.key === "Escape") hide(); }, options);
    window.addEventListener("scroll", hide, options);
    window.addEventListener("resize", hide, options);
    window.addEventListener("blur", hide, options);
    return () => {
      controller.abort();
      hide();
    };
  }, []);

  return <div ref={ref} id="ui-tooltip" className="ui-tooltip" role="tooltip" popover="manual" hidden />;
}
