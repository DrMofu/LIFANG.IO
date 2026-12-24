import { Check, ChevronUp, Gauge } from "lucide-react";
import { useId, useRef, type Ref } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useSettingsPopover } from "@/components/settings/use-settings-popover";
import type { FingertrickClip } from "@/lib/fingertricks/playback";

const speeds = [.1, .25, .5, .75, 1, 1.5, 2];

export function FingerSpeedMenu({ speed, onChange }: { speed: number; onChange(speed: number): void }) {
  const { t } = useLanguage();
  const id = useId();
  const { open, setOpen, trigger, panel } = useSettingsPopover(116);
  const label = t("播放速度");

  return (
    <div className="finger-speed"
      onBlur={e => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) panel.current?.hidePopover();
      }}
      onKeyDown={e => {
        if (open) e.stopPropagation();
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const menu = panel.current!;
        menu.showPopover();
        const items = Array.from(menu.querySelectorAll("button"));
        const i = items.findIndex(item => item === document.activeElement);
        const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 :
          i < 0 ? speeds.indexOf(speed) : (i + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
        items[next].focus();
      }}>
      <button ref={trigger} type="button" className="finger-speed-trigger" popoverTarget={id}
        aria-haspopup="menu" aria-controls={id} aria-expanded={open} aria-label={`${label} ${speed}×`}>
        <Gauge size={16} aria-hidden />
        {speed}×
        <ChevronUp size={14} aria-hidden />
      </button>
      <div id={id} ref={panel} popover="auto" role="menu" aria-label={label}
        className="formula-status-menu finger-speed-menu" onBeforeToggle={e => setOpen(e.newState === "open")}>
        {speeds.map(rate => (
          <button key={rate} type="button" role="menuitemradio" aria-checked={rate === speed}
            onClick={() => {
              panel.current?.hidePopover();
              trigger.current?.focus({ preventScroll: true });
              onChange(rate);
            }}>
            {rate}×
            <Check size={16} strokeWidth={2.5} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}

export function FingerTimeline({ slider, clip, index, onPlayStep, onSeek }: {
  slider: Ref<HTMLInputElement>;
  clip?: FingertrickClip;
  index: number;
  onPlayStep(index: number): void;
  onSeek(seconds: number): void;
}) {
  const { t } = useLanguage();
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const duration = clip?.duration ?? 1;
  return (
    <div className="finger-timeline">
      <input type="range" ref={slider} min={0} max={duration} step="any" defaultValue="0"
        aria-label={t("播放进度")} disabled={!clip} onChange={e => onSeek(e.currentTarget.valueAsNumber)} />
      <div className="finger-track">
        {clip?.steps.map((step, i, steps) => {
          const label = `${t("步骤")} ${i + 1} · ${step.notation}`;
          const gap = Math.min(step.start - (steps[i - 1]?.start ?? -duration),
            (steps[i + 1]?.start ?? duration) - step.start);
          return (
            <button key={i} type="button" className="finger-stop" aria-label={label} title={label}
              aria-current={i === index ? "step" : undefined} data-played={i <= index}
              style={{ left: `${100 * step.start / duration}%`, width: `min(24px, ${100 * gap / duration}%)` }}
              onPointerDown={e => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, moved: false };
              }}
              onPointerMove={e => {
                // A drag can start on a marker, including the very first one.
                if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                if (!drag.current.moved && Math.abs(e.clientX - drag.current.x) < 4) return;
                drag.current.moved = true;
                const rect = e.currentTarget.parentElement!.getBoundingClientRect();
                onSeek((e.clientX - rect.left) / rect.width * duration);
              }}
              onClick={e => {
                if (!e.detail || !drag.current?.moved) onPlayStep(i);
                drag.current = null;
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
