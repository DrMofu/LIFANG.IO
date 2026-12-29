import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";

// Calibrate density in CSS pixels, independent of the canvas backing resolution.
const SCATTER_POINTS_PER_PIXEL = 5000 / 756;

type Plot = {
  plotWidth: number;
  pointCount: number;
  x: (index: number) => number;
  y: (value: number) => number;
  pbIndex: number;
};

// Keep the bitmap in the SVG's coordinate system, between grid and curve.
export function TrendScatter({ points, plot, width, height }: {
  points: readonly (number | null)[];
  plot: Plot;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const limit = Math.max(3, Math.round(plot.plotWidth) * SCATTER_POINTS_PER_PIXEL);
    // The SVG already draws the PB. Space the remaining dots across valid results.
    const reserved = plot.pbIndex >= 0 ? 1 : 0;
    const count = plot.pointCount - reserved;
    const samples = Math.min(count, Math.round(limit) - reserved);
    const step = (count - 1) / Math.max(1, samples - 1);
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.fillStyle = getComputedStyle(canvas).color;
      ctx.globalAlpha = 0.38;
      let rank = 0;
      let sample = 0;
      for (let i = 0; i < points.length; i++) {
        const value = points[i];
        if (value === null || i === plot.pbIndex) continue;
        if (rank++ !== Math.round(sample * step)) continue;
        sample++;
        // Separate fills preserve the density of overlapping translucent dots.
        ctx.beginPath();
        ctx.arc(plot.x(i), plot.y(value), 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    draw();
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    let resolution: MediaQueryList;
    function watchRatio() {
      resolution = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      resolution.addEventListener("change", redraw, { once: true });
    }
    function redraw() {
      draw();
      watchRatio();
    }
    watchRatio();
    return () => {
      theme.disconnect();
      resolution.removeEventListener("change", redraw);
    };
  }, [points, plot, width, height]);

  return (
    <foreignObject width={width} height={height} pointerEvents="none" aria-hidden="true">
      <canvas ref={ref} className="trend-scatter" />
    </foreignObject>
  );
}

// A normal swipe must still scroll the page. Only consume moves after a hold.
export function useTrendTouch(ref: RefObject<SVGSVGElement | null>, enabled: boolean,
  inspect: (x: number, y: number) => void, clear: () => void) {
  const show = useEffectEvent(inspect);
  const dismiss = useEffectEvent(clear);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !enabled) return;
    let start: Touch | undefined;
    let timer = 0;
    let frame = 0;
    let active = false;
    function end() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      start = undefined;
      if (active) dismiss();
      active = false;
    }
    function begin(event: TouchEvent) {
      end();
      if (event.touches.length !== 1) return;
      start = event.touches[0];
      timer = window.setTimeout(() => {
        if (!start) return;
        active = true;
        show(start.clientX, start.clientY);
      }, 300);
    }
    function move(event: TouchEvent) {
      if (!start) return;
      if (event.touches.length !== 1 || !event.cancelable) return end();
      const { clientX, clientY } = event.touches[0];
      if (!active) {
        if (Math.hypot(clientX - start.clientX, clientY - start.clientY) > 8) end();
        return;
      }
      event.preventDefault();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => show(clientX, clientY));
    }
    svg.addEventListener("touchstart", begin, { passive: true });
    svg.addEventListener("touchmove", move, { passive: false });
    svg.addEventListener("touchend", end);
    svg.addEventListener("touchcancel", end);
    window.addEventListener("blur", end);
    return () => {
      end();
      svg.removeEventListener("touchstart", begin);
      svg.removeEventListener("touchmove", move);
      svg.removeEventListener("touchend", end);
      svg.removeEventListener("touchcancel", end);
      window.removeEventListener("blur", end);
    };
  }, [ref, enabled]);
}
