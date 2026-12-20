"use client";

import { useEffect, useRef } from "react";

export function TooltipLayer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tip = ref.current!;
    let anchor: Element | null = null;
    let timer: number | undefined;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };

    function hide() {
      if (!anchor) return;
      window.clearTimeout(timer);
      if (anchor.getAttribute("aria-describedby") === tip.id) anchor.removeAttribute("aria-describedby");
      anchor = null;
      tip.hidePopover?.();
      tip.hidden = true;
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
      const rect = target.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const left = Math.max(8, Math.min(center - width / 2, document.documentElement.clientWidth - width - 8));
      // Keep chart labels visible while the arrow tracks individual bins.
      const bounds = target.closest("[data-tooltip-bounds]")?.getBoundingClientRect() ?? rect;
      const above = bounds.top >= height + 18;
      tip.dataset.side = above ? "top" : "bottom";
      tip.style.left = left + "px";
      tip.style.top = (above ? bounds.top - height - 10 : Math.min(bounds.bottom + 10, innerHeight - height - 8)) + "px";
      tip.style.setProperty("--tip-anchor", (center - left) + "px");
      if (!target.hasAttribute("aria-describedby") && target.getAttribute("aria-label") !== label) {
        target.setAttribute("aria-describedby", tip.id);
      }
    }

    function enter(event: PointerEvent | FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const pointer = "pointerType" in event;
      if (pointer ? event.pointerType === "touch" || event.buttons : !event.target.matches(":focus-visible")) return;
      const target = event.target.closest("[data-tooltip]");
      if (!target || anchor === target) return;
      const adjacent = anchor?.hasAttribute("data-tooltip-detail") && !tip.hidden && target.hasAttribute("data-tooltip-detail");
      hide();
      anchor = target;
      timer = window.setTimeout(() => show(target), adjacent ? 0 : pointer ? 380 : 120);
    }

    document.addEventListener("pointerover", enter, options);
    document.addEventListener("pointerout", event => {
      if (!anchor || (event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-tooltip]"))) return;
      hide();
    }, options);
    document.addEventListener("focusin", enter, options);
    document.addEventListener("focusout", hide, options);
    document.addEventListener("pointerdown", hide, options);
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
