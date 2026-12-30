"use client";

import { FlipHorizontal2, X, Hand, LoaderCircle, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { PracticeMobilePanels } from "@/components/practice/practice-mobile-panels";
import { isFormulaTextEntryTarget, isTextEntryTarget } from "@/lib/browser/keyboard-shortcuts";
import { loadGlove } from "@/lib/fingertricks/assets";
import { describeFingers, describeGrip } from "@/lib/fingertricks/describe";
import { createPlayer } from "@/lib/fingertricks/player";
import { loadFingertricks, type PlaybackProvider } from "@/lib/fingertricks/playback";
import { followFormulaStep } from "./formula-panel";
import { FingerSpeedMenu, FingerTimeline, useFingertrickSpeed } from "./fingertrick-controls";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";

// Match Lab's motion clock without scaling real-time pauses or frame limits.
const MOTION_RATE_AT_1X = 0.5;

type Player = ReturnType<typeof createPlayer>;
type Viewer = NonNullable<Awaited<ReturnType<typeof import("@/lib/fingertricks/view/scene").mountScene>>>;
type StageProps = {
  active: FormulaVariantItem;
  moves: string[];
  provider?: PlaybackProvider;
  smallScreen: boolean;
  allowMirror: boolean;
  focus: boolean;
  topControls: ReactNode;
  viewResetButton(onClick: () => void): ReactNode;
  focusButton: ReactNode;
  formulaPanel(index?: number, onPlayStep?: (index: number) => void, completed?: number, fingerMoves?: string[]): ReactNode;
};

const MIRROR_KEY = "formula-fingertrick-mirror";

function useMirror(allowed: boolean) {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(MIRROR_KEY) === "1"; }
    catch { return false; }
  });
  const toggle = useCallback(() => {
    if (!allowed) return;
    setEnabled(!enabled);
    try { localStorage.setItem(MIRROR_KEY, enabled ? "0" : "1"); }
    catch { /* Keep the preference for this session. */ }
  }, [allowed, enabled]);
  return [allowed && enabled, toggle] as const;
}

export function FingertrickStage({
  active, moves, provider = loadFingertricks, focus, smallScreen, allowMirror, topControls, viewResetButton, focusButton, formulaPanel,
}: StageProps) {
  const { locale, t } = useLanguage();
  const { cubeStyle, faceColors, renderMaxFps } = useCubeAppearance();
  const canvas = useRef<HTMLCanvasElement>(null);
  const frontArea = useRef<HTMLDivElement>(null);
  const rearArea = useRef<HTMLDivElement>(null);
  const [mirror, toggleMirror] = useMirror(allowMirror);
  const slider = useRef<HTMLInputElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [take, setTake] = useState(0);
  const request = useMemo(() => ({ active, moves, provider, cubeStyle, faceColors, attempt, take }),
    [active, moves, provider, cubeStyle, faceColors, attempt, take]);
  const [loaded, setLoaded] = useState<{ request: typeof request; session?: { player: Player; view: Viewer; redraw(selected?: number): void } }>();
  const session = loaded?.request === request ? loaded.session : undefined;
  const player = session?.player;
  const view = session?.view;
  const failed = loaded?.request === request && !session;
  const [speed, setSpeed] = useFingertrickSpeed();
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [stoppedOnStep, setStoppedOnStep] = useState(false);
  const [playing, setPlaying] = useState(false);
  const redraw = session?.redraw;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const { active, moves, provider, cubeStyle, faceColors } = request;
      const [clip, glove, { mountScene }] = await Promise.all([
        provider({ method: active.key, moves, take: request.take, signal }),
        loadGlove(signal),
        import("@/lib/fingertricks/view/scene"),
      ]);
      if (signal.aborted) return;
      const view = await mountScene(canvas.current!, frontArea.current!, rearArea.current!, clip.steps, {
        style: cubeStyle, colors: faceColors, facelets: active.facelets, solvedStart: active.sourceCat === "triggers",
      }, glove, signal);
      if (!view || signal.aborted) return;
      const next = createPlayer(clip);
      const redraw = (selected?: number) => {
        if (signal.aborted) return;
        const frame = next.sample();
        view.draw(frame);
        setIndex(selected ?? frame.stepIndex);
        // A parallel regrip can outlast its turn. Seeking back must undo completion.
        const step = clip.steps[frame.stepIndex];
        setCompleted(frame.stepIndex + Number(next.time >= (step.turnEnd ?? step.end)));
        setStoppedOnStep(next.stoppedOnStep);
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

  useLayoutEffect(() => {
    if (mirror) view?.resetRear();
  }, [mirror, view]);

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
        const changed = player.advance((now - last) / 1000, speed * MOTION_RATE_AT_1X);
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
      if (allowMirror && event.key.toLowerCase() === "m") {
        event.preventDefault();
        toggleMirror();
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
  }, [player, view, redraw, allowMirror, toggleMirror]);

  useEffect(() => {
    const row = current.current;
    if (row?.parentElement) return followFormulaStep(row.parentElement, row);
  }, [index, smallScreen, player]);

  function playStep(i: number) {
    player?.playStep(i);
    // The exact boundary is also the previous move's final frame.
    redraw?.(i);
  }

  const steps = player?.clip.steps;
  const verified = player?.clip.verified;
  const takeNames = loaded?.session?.player.clip.takeNames;
  const panel = (
    <div className="practice-card ui-info-panel finger-panel">
      <div className="practice-title-line">
        <div className="finger-heading">
          <h2 className="practice-card-title">{(active.key === "pll-h:pll-h-2" || active.key === "pll-z:pll-z-2") ? (locale === "zh" ? "左手指法" : "Left hand") : t("指法")}</h2>
          {smallScreen ? <strong>{t(active.caseName)}</strong> : <span className="practice-kicker">FINGERTRICKS</span>}
        </div>
        {steps && (
          <span className="formula-hero-tag finger-verification" data-verified={verified} tabIndex={0}
            data-tooltip={t(verified ? "fingertricks.verifiedHint" : "fingertricks.pendingHint")}>
            {t(verified ? "fingertricks.verified" : "fingertricks.pending")}
          </span>
        )}
      </div>
      {takeNames && takeNames.length > 1 && (
        <div className="formula-methods" role="group" aria-label={t("指法方案")}>
          {takeNames.map((name, i) => (
            <button key={i} type="button" aria-pressed={take === i} onClick={() => setTake(i)}>
              {name ? t(name) : `${t("指法")} ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      <div className="finger-steps">
        {steps?.map((step, i) => (
          <button key={i} ref={i === index ? current : undefined} type="button" aria-current={i === index ? "step" : undefined}
            className={i < completed ? "done" : undefined}
            data-step-stop={i === index && stoppedOnStep || undefined}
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
  const fingerMoves = useMemo(() => steps?.map(s => s.notation), [steps]);
  const formula = player ? formulaPanel(index, playStep, completed, fingerMoves) : formulaPanel();
  return <>
    <div className="fm-stage finger-stage">
      <div className="finger-toolbar">
        {topControls}
        {allowMirror && (
          <button type="button" className="finger-mirror" aria-pressed={mirror} aria-keyshortcuts="M"
            aria-label={t("背面镜像")} data-tooltip={t("背面镜像") + " (M)"} onClick={toggleMirror}>
            <FlipHorizontal2 size={17} aria-hidden />{t("背面镜像")}
          </button>
        )}
      </div>
      <div className="finger-viewport">
        <canvas ref={canvas} aria-label={t("指法动画")} />
        <div ref={rearArea} className="finger-angle finger-rear" hidden={!mirror} onDoubleClick={view?.resetRear}>
          {mirror && <span>{t("背面镜像")}</span>}
        </div>
        {mirror && (
          <button type="button" className="finger-mirror-close" aria-label={t("关闭背面镜像")} onClick={toggleMirror}>
            <X size={16} />
          </button>
        )}
        <div ref={frontArea} className="finger-angle" onDoubleClick={view?.resetFront} />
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
