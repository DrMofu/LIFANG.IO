import { Fragment, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TutorialOrientationSettings } from "@/components/tutorials/tutorial-orientation-settings";
import { CubeFaceLabel } from "@/components/cube/cube-color-legend";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { TutorialAlgorithmPlayer } from "@/components/tutorials/tutorial-algorithm-player";
import { TutorialCubePlayground } from "@/components/tutorials/tutorial-cube-playground";
import {
  TutorialCubeStage,
  TutorialSolveFlow,
  TutorialTopCrossFocus,
  TutorialTopCrossFlow,
  TutorialTopEdgeAlignment,
  type TutorialCubeStageProps,
  type TutorialFlowStep,
} from "@/components/tutorials/tutorial-cube-stage";
import { TutorialCubeRoutes } from "@/components/tutorials/tutorial-cube-routes";
import { parseCubeRoutes } from "@/lib/tutorials/cube-routes";
import { TutorialNotationGallery } from "@/components/tutorials/tutorial-notation-gallery";
import { TutorialPllRecognition } from "@/components/tutorials/tutorial-pll-recognition";
import { getTutorialHeadings, toTutorialHeadingId } from "@/lib/tutorials/tutorial-headings";

type TutorialWidgetProps = Record<string, string>;
type TutorialWidgetRenderer = (props: TutorialWidgetProps) => ReactNode;

const TUTORIAL_WIDGETS: Record<string, TutorialWidgetRenderer> = {
  "algorithm-player": ({ title, algorithm, note, setupAlgorithm }) => (
    <TutorialAlgorithmPlayer title={title} algorithm={algorithm} note={note} setupAlgorithm={setupAlgorithm} />
  ),
  "orientation-settings": () => <TutorialOrientationSettings />,
  "cube-playground": () => <TutorialCubePlayground />,
  "top-cross-focus": () => <TutorialTopCrossFocus />,
  "top-cross-flow": () => <TutorialTopCrossFlow />,
  "top-edge-alignment": () => <TutorialTopEdgeAlignment />,
  "notation-gallery": ({ group }) => <TutorialNotationGallery group={group} />,
  "pll-recognition": ({ group }) => <TutorialPllRecognition group={group} />,
};

function parseWidgetObject(source: string | undefined): Record<string, unknown> {
  if (!source) return {};
  const value = JSON.parse(source) as unknown;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Tutorial widget props must be a JSON object");
  }

  return value as Record<string, unknown>;
}

function parseWidgetProps(source: string | undefined) {
  const props: TutorialWidgetProps = {};
  for (const [key, entry] of Object.entries(parseWidgetObject(source))) {
    if (typeof entry !== "string") throw new Error(`Tutorial widget prop ${key} must be a string`);
    props[key] = entry;
  }
  return props;
}

function parseStageNote(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("Expected a tutorial stage annotation");
  const { title, content, x, y, lineY } = value as Record<string, unknown>;
  if (typeof title !== "string" || typeof content !== "string"
    || typeof x !== "number" || !(x >= 0 && x <= 300)
    || typeof y !== "number" || !(y >= 0 && y <= 200)
    || typeof lineY !== "number" || !(lineY >= 14 && lineY <= 140)) {
    throw new Error("Invalid tutorial stage annotation: expected title, content, x, y and lineY");
  }
  return { title, content, x, y, lineY };
}

function parseCubeStageProps(source: string | undefined): TutorialCubeStageProps & { check?: string } {
  const { facelets, cameraLatitude, left, right, check } = parseWidgetObject(source);
  if (typeof facelets !== "string" || !/^[URFDLBX]{54}$/.test(facelets)
    || (cameraLatitude !== undefined && (typeof cameraLatitude !== "number" || !Number.isFinite(cameraLatitude)))) {
    throw new Error("Invalid tutorial cube stage: expected 54 facelets and optional cameraLatitude");
  }
  if (check !== undefined && (typeof check !== "string" || !check.trim())) {
    throw new Error("Expected a short completion check for the solve flow");
  }
  return { facelets, cameraLatitude, check, left: parseStageNote(left), right: parseStageNote(right) };
}

function renderWidget(name: string, propsSource: string | undefined, key: string) {
  if (name === "cube-routes") {
    return <TutorialCubeRoutes key={key} {...parseCubeRoutes(parseWidgetObject(propsSource))} />;
  }
  const render = TUTORIAL_WIDGETS[name];
  if (!render) throw new Error(`Unknown tutorial widget: ${name}`);
  return <Fragment key={key}>{render(parseWidgetProps(propsSource))}</Fragment>;
}

export function TutorialMarkdown({ markdown }: { markdown: string }) {
  const widgetPattern = /^<!--\s*tutorial-widget:([a-z0-9-]+)(?:\s+(\{(?:(?!-->)[\s\S])*?\}))?\s*-->$/gm;
  const content: ReactNode[] = [];
  const steps: TutorialFlowStep[] = [];
  let flowIndex: number | undefined;
  let cursor = 0;
  const components = {
    // `face:U` embeds the current face label; move notation such as `U` stays plain code.
    code: ({ children, className }: { children?: ReactNode; className?: string }) => {
      const face = /^face:([UDFBRL])$/.exec(String(children))?.[1];
      return face ? <CubeFaceLabel face={face as CubeFace} /> : <code className={className}>{children}</code>;
    },
    h2: ({ children }: { children?: ReactNode }) => {
      const title = String(children);
      return <h2 id={toTutorialHeadingId(title)}>{children}</h2>;
    },
  };

  for (const match of markdown.matchAll(widgetPattern)) {
    const index = match.index ?? 0;
    const markdownChunk = markdown.slice(cursor, index);
    if (markdownChunk.trim()) {
      content.push(
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} key={`markdown-${cursor}`}>
          {markdownChunk}
        </ReactMarkdown>,
      );
    }
    const key = `widget-${index}`;
    if (match[1] === "solve-flow") {
      flowIndex = content.length;
    } else if (match[1] === "cube-stage") {
      const { check, ...stage } = parseCubeStageProps(match[2]);
      if (check) {
        const heading = getTutorialHeadings(markdownChunk).at(-1);
        if (!heading) throw new Error("A solve flow stage must follow a step heading");
        const label = heading.title.replace(/^第.+?步：/, "");
        steps.push({ id: heading.id, label, check, facelets: stage.facelets, cameraLatitude: stage.cameraLatitude });
      }
      content.push(<TutorialCubeStage key={key} {...stage} />);
    } else {
      content.push(renderWidget(match[1], match[2], key));
    }
    cursor = index + match[0].length;
  }

  // Reuse each step's actual goal and viewing angle in the overview.
  if (flowIndex !== undefined) {
    content.splice(flowIndex, 0, <TutorialSolveFlow key="solve-flow" steps={steps} />);
  }

  const finalChunk = markdown.slice(cursor);
  if (finalChunk.trim()) {
    content.push(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} key={`markdown-${cursor}`}>
        {finalChunk}
      </ReactMarkdown>,
    );
  }

  return <div className="tutorial-markdown">{content}</div>;
}
