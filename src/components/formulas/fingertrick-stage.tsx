"use client";

import { Copy, Hand, LoaderCircle, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { useNotification } from "@/components/notifications/notification-provider";
import { PracticeMobilePanels } from "@/components/practice/practice-mobile-panels";
import { isFormulaTextEntryTarget, isTextEntryTarget } from "@/lib/browser/keyboard-shortcuts";
import { loadGlove } from "@/lib/fingertricks/assets";
import { describeFingers, describeGrip } from "@/lib/fingertricks/describe";
import { createPlayer } from "@/lib/fingertricks/player";
import { loadFingertricks, type PlaybackProvider } from "@/lib/fingertricks/playback";
import { FingerSpeedMenu, FingerTimeline, useFingertrickSpeed } from "./fingertrick-controls";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";

type Player = ReturnType<typeof createPlayer>;
type Viewer = NonNullable<Awaited<ReturnType<typeof import("@/lib/fingertricks/view/scene").mountScene>>>;
type StageProps = {
  active: FormulaVariantItem;
  moves: string[];
  provider?: PlaybackProvider;
  smallScreen: boolean;
  focus: boolean;
  topControls: ReactNode;
  viewResetButton(onClick: () => void): ReactNode;
  focusButton: ReactNode;
  formulaPanel(index?: number, onPlayStep?: (index: number) => void): ReactNode;
};

export function FingertrickStage({
  active, moves, provider = loadFingertricks, focus, smallScreen, topControls, viewResetButton, focusButton, formulaPanel,
}: StageProps) {
  const { locale, t } = useLanguage();
  const { notify } = useNotification();
  const { cubeStyle, faceColors, renderMaxFps } = useCubeAppearance();
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ active, moves, provider, cubeStyle, faceColors, attempt }),
    [active, moves, provider, cubeStyle, faceColors, attempt]);
  const [loaded, setLoaded] = useState<{ request: typeof request; session?: { player: Player; view: Viewer; redraw(selected?: number): void } }>();
  const session = loaded?.request === request ? loaded.session : undefined;
  const player = session?.player;
  const view = session?.view;
  const failed = loaded?.request === request && !session;
  const [speed, setSpeed] = useFingertrickSpeed();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const redraw = session?.redraw;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const { active, moves, provider, cubeStyle, faceColors } = request;
      const [clip, glove, { mountScene }] = await Promise.all([
        provider({ method: active.key, moves, signal }),
        loadGlove(signal),
        import("@/lib/fingertricks/view/scene"),
      ]);
      if (signal.aborted) return;
      const view = await mountScene(canvas.current!, clip.steps, {
        style: cubeStyle, colors: faceColors, facelets: active.facelets, solvedStart: active.sourceCat === "triggers",
      }, glove, signal);
      if (!view || signal.aborted) return;
      const next = createPlayer(clip);
      const redraw = (selected?: number) => {
        if (signal.aborted) return;
        const frame = next.sample();
        view.draw(frame);
        setIndex(selected ?? frame.stepIndex);
        setPlaying(next.playing);
        if (slider.current) {
          slider.current.valueAsNumber = next.time;
          slider.current.parentElement?.style.removeProperty("--pan");
          slider.current.parentElement?.style.setProperty("--played", (100 * next.time / clip.duration) + "%");
        }
      };
      setLoaded({ request, session: { player: next, view, redraw } });
    }
    load().catch(error => {
      if (!signal.aborted) {
        controller.abort();
        console.error(error);
        setLoaded({ request });
      }
    });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    view?.focus(focus);
    redraw?.();
  }, [view, focus, redraw]);

  useEffect(() => {
    if (!player || !playing) return;
    let last = performance.now();
    let id: number;
    function tick(now: number) {
      if (!player?.playing) return;
      if (now > last && (!renderMaxFps || now - last >= 1000 / renderMaxFps - 1)) {
        const changed = player.advance((now - last) / 1000, speed);
        last = now;
        if (changed) redraw?.();
      }
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    const resetTime = () => { last = performance.now(); };
    document.addEventListener("visibilitychange", resetTime);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", resetTime);
    };
  }, [player, playing, speed, renderMaxFps, redraw]);

  function run(action: (p: Player) => void) {
    if (!player) return;
    action(player);
    redraw?.();
  }

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (!player || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        document.querySelector("dialog[open]")) return;
      const space = event.key === " " && !event.shiftKey;
      if (event.repeat && !space) return;
      if (event.key.toLowerCase() === "r" && !isTextEntryTarget(event.target)) {
        event.preventDefault();
        view?.reset();
        return;
      }
      if (isFormulaTextEntryTarget(event.target) && !(space && event.target === slider.current)) return;
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      if (event.key === "ArrowLeft") player.previous();
      else if (event.key === "ArrowRight") player.next();
      else if (space || event.key.toLowerCase() === "p") player.toggle();
      else return;
      event.preventDefault();
      redraw?.();
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [player, view, redraw]);

  useEffect(() => {
    const row = current.current;
    if (!row || row.closest("[inert]")) return;
    const list = row.parentElement!;
    const bounds = list.getBoundingClientRect(), rect = row.getBoundingClientRect();
    if (rect.top < bounds.top) list.scrollTop += rect.top - bounds.top;
    if (rect.bottom > bounds.bottom) list.scrollTop += rect.bottom - bounds.bottom;
  }, [index, smallScreen, player]);

  function playStep(i: number) {
    player?.playStep(i);
    // The exact boundary is also the previous move's final frame.
    redraw?.(i);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(player!.clip.steps.map(s => s.symbol).join(" "));
      notify("success", t("指法已复制"), "formula-success");
    } catch {
      notify("error", t("复制失败，请重试"), "formula-error");
    }
  }

  const steps = player?.clip.steps;
  const panel = (
    <div className="practice-card ui-info-panel finger-panel">
      <div className="practice-title-line">
        <h2 className="practice-card-title">{active.key === "pll-h:pll-h-2" ? (locale === "zh" ? "左手指法" : "Left hand") : t("指法")}</h2>
        {smallScreen ? <strong>{t(active.caseName)}</strong> : <span className="practice-kicker">FINGERTRICKS</span>}
        {steps && <>
          <span className="finger-position">{index + 1} / {steps.length}</span>
          <button type="button" aria-label={t("复制指法")} onClick={copy}><Copy size={16} /></button>
        </>}
      </div>
      <div className="finger-steps">
        {steps?.map((step, i) => (
          <button key={i} ref={i === index ? current : undefined} type="button" aria-current={i === index ? "step" : undefined}
            onClick={() => playStep(i)}>
            {step.symbol.split(" ").map(symbol => {
              const grip = symbol.startsWith("G(");
              return (
                <span className="finger-row" key={symbol}>
                  {grip ? <Hand size={16} aria-hidden /> : <span>{i + 1}</span>}
                  <span className="formula-notation">
                    {symbol.split(/(?<=[,+])/).map((part, j) => (
                      <Fragment key={j}>{j > 0 && <wbr />}{part}</Fragment>
                    ))}
                  </span>
                  <span className="finger-driver">
                    {grip ? describeGrip(symbol, locale).map(label => <span key={label}>{label}</span>)
                      : describeFingers(step, locale)}
                    {!grip && step.estimated && <small>{t("推测")}</small>}
                  </span>
                </span>
              );
            })}
          </button>
        ))}
      </div>
    </div>
  );
  const formula = player ? formulaPanel(index, playStep) : formulaPanel();
  return <>
    <div className="fm-stage finger-stage">
      {topControls}
      <div className="finger-viewport">
        <canvas ref={canvas} aria-label={t("指法动画")} onDoubleClick={view?.reset} />
        {!player && (
          <div className="finger-load" role="status">
            {failed ? <>
              {t("指法加载失败")}
              <button type="button" className="ui-setting-action" onClick={() => setAttempt(n => n + 1)}>{t("重试")}</button>
            </> : <>
              <LoaderCircle className="app-notice-spinner" size={16} aria-hidden />
              {t("指法数据加载中…")}
            </>}
          </div>
        )}
      </div>
      <div className="stage-timer-stack formula-stage-timer-stack finger-player">
        <FingerTimeline slider={slider} clip={player?.clip} index={index} onPlayStep={playStep}
          onSeek={seconds => run(p => p.seek(seconds))} />
        <div className="formula-timer-controls finger-controls" role="group" aria-label={t("公式显示控制")}>
          <FingerSpeedMenu speed={speed} onChange={setSpeed} />
          <div className="finger-transport">
            <button type="button" aria-label={t("上一步")} aria-keyshortcuts="ArrowLeft" disabled={!player} onClick={() => run(p => p.previous())}><SkipBack /></button>
            <button type="button" className="finger-play" aria-label={t(playing ? "暂停" : "播放公式")} aria-keyshortcuts="Space P"
              disabled={!player} onClick={() => run(p => p.toggle())}>
              {playing ? <Pause /> : <Play />}
            </button>
            <button type="button" aria-label={t("下一步")} aria-keyshortcuts="ArrowRight" disabled={!player} onClick={() => run(p => p.next())}><SkipForward /></button>
          </div>
          <div className="formula-display-controls">
            {view && viewResetButton(view.reset)}
            {focusButton}
          </div>
        </div>
      </div>
    </div>
    <div className="fm-side">
      {smallScreen ? <PracticeMobilePanels panels={[panel, formula]} /> : <>{formula}{panel}</>}
    </div>
  </>;
}
