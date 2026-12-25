import { Check, ChevronUp, Gauge } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useSettingsPopover } from "@/components/settings/use-settings-popover";
import type { FingertrickClip } from "@/lib/fingertricks/playback";

const speeds = [.1, .25, .5, .75, 1, 1.5, 2];
const SPEED_KEY = "formula-fingertrick-speed";

export function useFingertrickSpeed() {
  const [speed, setSpeed] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(SPEED_KEY));
      return speeds.includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });

  function changeSpeed(rate: number) {
    setSpeed(rate);
    try {
      window.localStorage.setItem(SPEED_KEY, String(rate));
    } catch { /* Playback still works without browser storage. */ }
  }

  return [speed, changeSpeed] as const;
}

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

function TimelineArrow({ direction, start, release }: {
  direction: number;
  start: (direction: number, held: boolean) => void;
  release: () => void;
}) {
  const { locale } = useLanguage();
  const label = direction < 0 ? (locale === "zh" ? "向左移动时间轴" : "Scroll timeline left")
    : (locale === "zh" ? "向右移动时间轴" : "Scroll timeline right");
  return (
    <button type="button" className="finger-scroll" aria-label={label}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start(direction, true);
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onClick={e => { if (!e.detail) start(direction, false); }}>
      <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
        <path fill="currentColor" d={direction < 0 ? "M10 1 1 8l9 7Z" : "M2 1l9 7-9 7Z"} />
      </svg>
    </button>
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
  const drag = useRef<{ x: number; left: number; width: number; moved: boolean } | null>(null);
  const duration = clip?.duration ?? 1;
  const times = useMemo(() => clip?.steps.map(step => step.contact ?? step.start) ?? [], [clip]);
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useLayoutEffect(() => {
    const rail = track.current!;
    const timeline = rail.parentElement!;
    const wrapper = timeline.parentElement!;
    const resize = new ResizeObserver(() => {
      wrapper.toggleAttribute("data-scrollable", times.length * 32 > wrapper.clientWidth - 12);
    });
    resize.observe(wrapper);
    const observer = new IntersectionObserver(entries => {
      setEdges(prev => {
        const next = { ...prev };
        for (const entry of entries) {
          if (entry.target === rail.firstElementChild) next.left = !entry.isIntersecting;
          else next.right = !entry.isIntersecting;
        }
        return next;
      });
    }, { root: timeline });
    observer.observe(rail.firstElementChild!);
    observer.observe(rail.lastElementChild!);
    return () => {
      resize.disconnect();
      observer.disconnect();
      timeline.style.removeProperty("--pan");
    };
  }, [times]);

  const motion = useRef({ frame: 0, held: false, remaining: 0 });
  const release = () => { motion.current.held = false; };
  useLayoutEffect(() => {
    const state = motion.current;
    function stop() {
      cancelAnimationFrame(state.frame);
      state.held = false;
      state.remaining = 0;
    }
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("blur", stop);
    };
  }, [clip]);

  function startPan(direction: number, held: boolean) {
    const state = motion.current;
    cancelAnimationFrame(state.frame);
    state.held = held;
    const distance = 56 * direction + (state.remaining * direction > 0 ? state.remaining : 0);
    state.remaining = distance;
    let start: number | undefined;
    let last = 0;
    const tick = (now: number) => {
      if (start === undefined) {
        start = last = now;
        pan(0);
      } else if (!track.current?.parentElement?.style.getPropertyValue("--pan")) {
        state.remaining = 0;
        return;
      }
      const elapsed = now - start;
      const t = Math.min(1, elapsed / 240);
      // A tap eases to rest. Holding adds a smooth acceleration into continuous scrolling.
      const remaining = distance * (1 - t * t * (3 - 2 * t));
      const speed = state.held ? Math.max(0, Math.min(1, (elapsed - 140) / 100)) * .2 : 0;
      const delta = state.remaining - remaining + direction * speed * Math.min(now - last, 50);
      last = now;
      state.remaining = remaining;
      if (delta && !pan(delta)) {
        state.remaining = 0;
        return;
      }
      if (state.held || remaining) state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  function pan(pixels: number) {
    const rail = track.current!;
    const timeline = rail.parentElement!;
    const input = timeline.querySelector("input")!;
    const rect = rail.getBoundingClientRect();
    const inset = rail.offsetLeft;
    const viewport = timeline.getBoundingClientRect();
    const max = rect.width - viewport.width + 2 * inset;
    const offset = viewport.left + inset - rect.left;
    const next = Math.max(0, Math.min(max, offset + pixels));
    if (!timeline.style.getPropertyValue("--pan")) onSeek(input.valueAsNumber);
    timeline.style.setProperty("--pan", `${-next}px`);
    return next > 0 && next < max;
  }

  useLayoutEffect(() => {
    if (!clip) return;
    const rail = track.current!;
    const timeline = rail.parentElement!;
    const input = timeline.querySelector("input")!;
    function scrub(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented || rail.style.transform) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = horizontal ? event.deltaX : event.shiftKey ? event.deltaY : 0;
      if (!delta) return;
      const width = rail.getBoundingClientRect().width;
      if (!width) return;
      event.preventDefault();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? timeline.clientWidth : 1;
      onSeek(input.valueAsNumber + delta * unit / width * duration);
    }
    timeline.addEventListener("wheel", scrub, { passive: false });
    return () => timeline.removeEventListener("wheel", scrub);
  }, [clip, duration, onSeek]);

  useLayoutEffect(() => {
    const rail = track.current!;
    if (!times.length) return;
    // Keep the dots at exact contact times. Only nudge the text when adjacent
    // moves collide, reserving enough room on the right for the remaining labels.
    const layout = () => {
      const labels = Array.from(rail.querySelectorAll<HTMLElement>(".finger-move"));
      const width = rail.getBoundingClientRect().width;
      if (!width || !labels.length) return;
      const widths = labels.map(label => label.offsetWidth + 3);
      const positions = times.map(time => time / duration * width);
      const fit = positions.slice(1).map((x, i) => 2 * (x - positions[i]) / (widths[i] + widths[i + 1]));
      const compact = widths.map((w, i) => w * Math.max(.68, Math.min(1, fit[i - 1] ?? 1, fit[i] ?? 1)));
      const scale = Math.min(1, width / compact.reduce((sum, w) => sum + w, 0));
      const sizes = compact.map(w => w * scale);
      let right = width;
      const starts = positions.map((x, i) => x - sizes[i] / 2);
      for (let i = labels.length - 1; i >= 0; i--) {
        starts[i] = Math.min(starts[i], right - sizes[i]);
        right = starts[i];
      }
      let left = 0;
      labels.forEach((label, i) => {
        const start = Math.max(left, starts[i]);
        const offset = start + sizes[i] / 2 - positions[i];
        label.style.transform = `translateX(calc(-50% + ${offset}px)) scaleX(${sizes[i] / widths[i]})`;
        left = start + sizes[i];
      });
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [duration, times]);
  return (
    <div className="finger-timeline-wrap">
      {edges.left && <TimelineArrow key="left" direction={-1} start={startPan} release={release} />}
      <div className="finger-timeline"
        onPointerDown={e => {
          if (!clip || !e.isPrimary || e.button !== 0) return;
          const marker = (e.target as Element).closest("button");
          const rail = track.current!;
          const { left, width } = rail.getBoundingClientRect();
          // Freeze the window while scrubbing so moving the playhead cannot
          // shift the time underneath a stationary pointer.
          rail.style.transform = getComputedStyle(rail).transform;
          (marker ?? e.currentTarget).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, left, width, moved: !marker };
          if (!marker) {
            e.preventDefault();
            e.currentTarget.querySelector("input")?.focus({ preventScroll: true });
            onSeek((e.clientX - left) / width * duration);
          }
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || !e.isPrimary || !(e.target as Element).hasPointerCapture(e.pointerId)) return;
          if (!start.moved && Math.abs(e.clientX - start.x) < 4) return;
          start.moved = true;
          onSeek((e.clientX - start.left) / start.width * duration);
        }}
        onLostPointerCapture={e => {
          if (e.isPrimary) track.current?.style.removeProperty("transform");
        }}
      >
        <input type="range" ref={slider} min={0} max={duration} step="any" defaultValue="0"
          aria-label={t("播放进度")} disabled={!clip} onChange={e => onSeek(e.currentTarget.valueAsNumber)} />
        <div className="finger-track" ref={track} style={{ minWidth: times.length * 32 }}>
          <i aria-hidden="true" />
          {clip?.steps.map((step, i) => {
            const label = `${t("步骤")} ${i + 1} · ${step.notation}`;
            const gap = Math.min(times[i] - (times[i - 1] ?? -duration),
              (times[i + 1] ?? duration) - times[i]);
            return (
              <button key={i} type="button" className="finger-stop" aria-label={label} title={label}
                aria-current={i === index ? "step" : undefined} data-played={i <= index}
                style={{ left: `${100 * times[i] / duration}%`, width: `min(24px, ${100 * gap / duration}%)` }}
                onClick={e => {
                  if (!e.detail || !drag.current?.moved) onPlayStep(i);
                  drag.current = null;
                }}
              >
                <span className="finger-move" aria-hidden>{step.notation}</span>
              </button>
            );
          })}
          <i aria-hidden="true" />
        </div>
      </div>
      {edges.right && <TimelineArrow key="right" direction={1} start={startPan} release={release} />}
    </div>
  );
}
