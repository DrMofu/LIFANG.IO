"use client";
import { useSearchGuard } from "@/lib/search/client";

import { ArrowRight, Check, ChevronsLeft, ChevronsRight, ChevronsUp, X } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { mountSmartCube, type SmartCubeApi } from "@/lib/cube/smart-cube";
import { useLanguage } from "@/components/i18n/language-provider";
import { TrainerLayout, TrainerScorePanel, TrainerSettingsCard, TrainerTimer, type TrainerPageProps } from "@/components/trainer/trainer-panels";
import { useTrainerCountdown } from "@/components/trainer/use-trainer-countdown";
import { isTextEntryTarget, useKeyboardHints } from "@/lib/browser/keyboard-shortcuts";
import { createSnapshotStore } from "@/lib/browser/snapshot-store";
import { COLOR_LABEL, COLOR_LIST, COLOR_PALETTES, getFaceHexColors, getOrientationMapping, HARDWARE_ORIENTATION, isValidOrientation, type CubeColor } from "@/lib/cube/cube-appearance";
import { getArchiveScopedStorageKey } from "@/lib/records/solve-history";
import {
  SIDES, colorScore, colorSequence, sideForKey,
  type ColorAnswer, type ColorPrompt, type Side,
} from "@/lib/training/color-reaction";
import { fmtShort } from "@/lib/utils/format";

const TOP_KEY = "cfop-trainer-color-top";
const labels = { L: "左侧", B: "背面", R: "右侧" };
const shortcuts = {
  L: [ChevronsLeft, "A", "ArrowLeft"],
  B: [ChevronsUp, "W", "ArrowUp"],
  R: [ChevronsRight, "D", "ArrowRight"],
} as const;
type Phase = "idle" | "countdown" | "question" | "feedback" | "done";

function storedTop(fallback: CubeColor) {
  try {
    const saved = localStorage.getItem(getArchiveScopedStorageKey(TOP_KEY));
    return COLOR_LIST.find(color => color === saved) ?? fallback;
  } catch { return fallback; }
}

function Sticker({ color }: { color: CubeColor }) {
  const { t } = useLanguage();
  const { colorPaletteId } = useCubeAppearance();
  return <span role="img" className="color-sticker" aria-label={t(COLOR_LABEL[color])}
    style={{ backgroundColor: COLOR_PALETTES[colorPaletteId].colors[color] }} />;
}

function ResultMark({ correct }: { correct: boolean }) {
  const { t } = useLanguage();
  const Icon = correct ? Check : X;
  return <Icon size={18} strokeWidth={3} className={correct ? "color-correct" : "color-wrong"}
    role="img" aria-label={t(correct ? "正确" : "错误")} />;
}

function ColorRecord({ answer, index }: { answer: ColorAnswer; index: number }) {
  const { t } = useLanguage();
  const { front, target, side, choice, ms } = answer;
  const correct = choice === side;
  const pair = t("trainer.colorPair").replace("{front}", t(COLOR_LABEL[front])).replace("{target}", t(COLOR_LABEL[target]));
  const verdict = correct ? `${t("正确")} ${t(labels[side])}`
    : t("trainer.colorCorrection").replace("{choice}", t(labels[choice])).replace("{side}", t(labels[side]));
  return <li className="hist-row">
    <span className="hr-i">#{index}</span>
    <span className="color-pair" role="img" aria-label={pair} data-tooltip={pair}>
      <Sticker color={front} />
      <ArrowRight size={16} aria-hidden="true" />
      <Sticker color={target} />
    </span>
    <span className="color-verdict" role="group" aria-label={verdict} data-tooltip={verdict}>
      <ResultMark correct={correct} />
      {!correct && <s>{t(labels[choice])}</s>}
      <span>{t(labels[side])}</span>
    </span>
    <span className="hr-t">{fmtShort(ms)}</span>
  </li>;
}

export function ColorReactionTrainer(props: TrainerPageProps) {
  const { selectedPhase, setSelectedPhase, sessionRoundLimit, setSessionRoundLimit, isSmallScreen } = props;
  const { t, locale } = useLanguage();
  const { orientation, colorPaletteId, cubeStyle } = useCubeAppearance();
  const showKeyboardHints = useKeyboardHints() && !isSmallScreen;
  const cubeMount = useRef<HTMLDivElement>(null);
  const cubeApi = useRef<SmartCubeApi | null>(null);
  const [cubeReady, setCubeReady] = useState(false);
  const [top, setTop] = useState(() => storedTop(orientation.top));
  const [phase, setPhase] = useState<Phase>("idle");
  const { countdown, startCountdown } = useTrainerCountdown(phase === "countdown");
  const [questions, setQuestions] = useState<ColorPrompt[]>([]);
  const [answers, setAnswers] = useState<ColorAnswer[]>([]);
  const [time] = useState(() => createSnapshotStore(0));
  const started = useRef<number | null>(null);
  const active = phase !== "idle" && phase !== "done";
  useSearchGuard(active);
  const feedback = phase === "feedback" ? answers.at(-1) : undefined;
  const prompt = phase === "question" ? questions[answers.length] : feedback;
  const score = colorScore(answers);
  const preview = isValidOrientation(top, orientation.front) ? orientation.front : COLOR_LIST.find(c => isValidOrientation(top, c))!;
  const front = prompt?.front ?? preview;
  const topText = t(COLOR_LABEL[top]) + (locale === "en" ? " on top" : "顶");

  // Use the standard U/R/F/D/L/B sticker order. U is white in hardware orientation.
  const visibleFront = phase === "countdown" ? "white" : front;
  const frontFace = phase === "countdown" ? "U" : getOrientationMapping({ top, front }).hardwareFaces.F;
  useLayoutEffect(() => {
    const mount = cubeMount.current;
    if (!mount) return;
    const cube = mountSmartCube(mount, {
      cubeStyle,
      orientation: HARDWARE_ORIENTATION,
      faceColors: getFaceHexColors(HARDWARE_ORIENTATION, colorPaletteId),
      defaultDisplayState: { cameraDistance: 5.8, cameraLatitude: 21, cameraLongitude: 22 },
      fitToViewport: true,
      showBackFaceProjection: false,
      interactionLocked: true,
      wheelZoomEnabled: false,
      pinchZoomEnabled: false,
      maxFps: null,
      initialFormulaFacelets: "U".repeat(54),
    });
    cubeApi.current = cube;
    setCubeReady(Boolean(cube));
    return () => {
      cube?.dispose();
      cubeApi.current = null;
    };
  }, [cubeStyle, colorPaletteId]);

  useLayoutEffect(() => {
    cubeApi.current?.setFormulaFacelets("U".repeat(18) + frontFace.repeat(9) + "U".repeat(27));
  }, [frontFace, cubeStyle, colorPaletteId]);

  function reset() {
    setPhase("idle");
    setAnswers([]);
    time.setSnapshot(0);
  }

  function finish() {
    started.current = null;
    if (!answers.length) return reset();
    setPhase("done");
    time.setSnapshot(score.average ?? 0);
  }

  async function toggleTest() {
    if (active) return finish();
    if (!cubeReady) return;
    setAnswers([]);
    setQuestions(colorSequence(top, sessionRoundLimit));
    setPhase("countdown");
    time.setSnapshot(0);
    if (await startCountdown()) setPhase("question");
  }

  // The cube schedules its repaint above. Start the clock in that same browser frame.
  useLayoutEffect(() => {
    if (phase !== "question") return;
    time.setSnapshot(0);
    let frame = requestAnimationFrame(() => {
      const start = performance.now();
      started.current = start;
      frame = requestAnimationFrame(function tick() {
        if (started.current === null) return;
        time.setSnapshot(performance.now() - start);
        frame = requestAnimationFrame(tick);
      });
    });
    return () => { cancelAnimationFrame(frame); started.current = null; };
  }, [phase, time]);

  const advance = useEffectEvent(() => {
    if (answers.length === sessionRoundLimit) finish();
    else setPhase("question");
  });

  useEffect(() => {
    if (!feedback) return;
    const delay = feedback.choice === feedback.side ? 300 : 650;
    const timer = window.setTimeout(advance, delay);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function answer(choice: Side) {
    if (!prompt || started.current === null) return;
    const ms = Math.round(performance.now() - started.current);
    started.current = null;
    time.setSnapshot(ms);
    setAnswers([...answers, { ...prompt, choice, ms }]);
    setPhase("feedback");
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
      isTextEntryTarget(event.target) || document.querySelector("dialog[open]")) return;
    const side = sideForKey(event.key);
    if (event.key !== " " && !(active && side)) return;
    if (event.key === " " && event.target instanceof HTMLButtonElement && !event.target.closest(".trainer-timer-controls")) return;
    event.preventDefault();
    if (event.repeat) return;
    if (side) answer(side);
    else toggleTest();
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const settings = <TrainerSettingsCard selectedPhase={selectedPhase} settingsLocked={active} hint={topText}
    sessionRoundLimit={sessionRoundLimit} onSelectPhase={isSmallScreen ? setSelectedPhase : undefined}
    updateSessionRoundLimit={value => { setSessionRoundLimit(value); reset(); }}>
    <div className="ui-setting-stack ui-setting-divider">
      <b>{t("顶面颜色")}</b>
      <div className="color-options" role="group" aria-label={t("顶面颜色")}>
        {COLOR_LIST.map(color => <button type="button" key={color} aria-pressed={color === top} disabled={active}
          aria-label={t(COLOR_LABEL[color])} onClick={event => {
            if (event.detail) event.currentTarget.blur();
            if (color === top) return;
            setTop(color);
            reset();
            try { localStorage.setItem(getArchiveScopedStorageKey(TOP_KEY), color); } catch { /* In-memory setting remains usable. */ }
          }}><Sticker color={color} /></button>)}
      </div>
    </div>
  </TrainerSettingsCard>;

  const records = <div className="trainer-history-panel ui-info-panel color-records">
    <div className="practice-card-head">
      <div className="practice-title-line">
        <div className="practice-card-title">{t("本组记录")}</div><span className="practice-kicker" aria-hidden="true">RECENT</span>
      </div>
    </div>
    {answers.length ? <ol className="hist-list color-rows">
      {answers.toReversed().map((answer, i) =>
        <ColorRecord key={answers.length - i} index={answers.length - i} answer={answer} />)}
    </ol> : <div className="hist-empty">{t("暂无记录")}</div>}
  </div>;

  const scorePanel = <TrainerScorePanel historyList={null} summary={{
    kind: "color", recognitionCorrect: score.correct, recognitionWrong: score.wrong,
    recognitionAccuracy: score.accuracy, recognitionAverageResponseMs: score.average,
  }} />;
  const question = (
    <div className="color-prompt">
      <div className="color-buttons">
        {SIDES.map(side => {
          const mark = feedback && (side === feedback.side ? "correct" : side === feedback.choice ? "wrong" : undefined);
          const [Arrow, key, code] = shortcuts[side];
          return <button key={side} type="button" className="practice-btn practice-btn-ghost" data-result={mark}
            data-chosen={feedback?.choice === side || undefined}
            disabled={!active || phase === "countdown"} aria-disabled={phase !== "question"} aria-keyshortcuts={code + " " + key}
            onClick={event => { if (event.detail) event.currentTarget.blur(); answer(side); }}>
            <span className="color-direction">
              {mark ? <ResultMark correct={mark === "correct"} /> : <Arrow size={34} strokeWidth={2.8} aria-hidden="true" />}
            </span>
            {t(labels[side])}
            {!isSmallScreen && <kbd aria-hidden="true">{key}</kbd>}
          </button>;
        })}
      </div>
      <div className="color-question" aria-live="polite">
        {prompt ? <><Sticker color={prompt.target} />{t("在哪一面？")}</> : phase === "done" && t("平均反应")}
      </div>
    </div>
  );

  return (
    <TrainerLayout {...props} settingsLocked={active} selectPhase={setSelectedPhase}
      settings={settings} score={scorePanel} secondary={records} mobileHistory={records}>
      <div ref={cubeMount} className="cube-mount" role="img" aria-label={t("正面") + " " + t(COLOR_LABEL[visibleFront])} />
      <TrainerTimer wide={!isSmallScreen} prompt={question} state={phase} countdown={countdown}
        progress={`${answers.length}/${sessionRoundLimit}`} time={time} active={active}
        onToggle={toggleTest} disabled={!cubeReady} showKeyboardHints={showKeyboardHints}
        secondary={<div className="trainer-session-progress color-top">
          <span className="trainer-session-progress-label">{t("顶面颜色")}</span>
          <Sticker color={top} />
        </div>} />
    </TrainerLayout>
  );
}
