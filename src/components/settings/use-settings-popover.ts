import { useLayoutEffect, useRef, useState } from "react";

export function useSettingsPopover(preferredWidth: number) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current!;
    const menu = panel.current!;
    function position() {
      const rect = button.getBoundingClientRect();
      const width = Math.min(window.innerWidth - 24, Math.max(rect.width, preferredWidth));
      menu.style.width = `${width}px`;
      const below = window.innerHeight - rect.bottom;
      const above = below < menu.scrollHeight + 20 && rect.top > below;
      Object.assign(menu.style, {
        left: `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`,
        top: above ? "auto" : `${rect.bottom + 8}px`,
        bottom: above ? `${window.innerHeight - rect.top + 8}px` : "auto",
        maxHeight: `${Math.max(44, (above ? rect.top : below) - 20)}px`,
      });
    }
    const frame = requestAnimationFrame(position);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", position, true);
    };
  }, [open, preferredWidth]);

  return { open, setOpen, trigger, panel };
}
