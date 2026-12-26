import { memo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { FormulaCubeImage } from "@/components/cube/formula-cube-image";
import { useClientReady } from "@/lib/browser/client-ready";
import { COLOR_LABEL, DEFAULT_ORIENTATION, getFaceColors, getFaceHexColors } from "@/lib/cube/cube-appearance";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { DEFAULT_CUBE_STYLE } from "@/lib/cube/cube-style";
import { formulaPath } from "@/lib/formulas/formula-routes";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import {
  caseLabel, descriptions, features, shapes, terms, views, type Feature, type Shape, type View,
} from "@/lib/tutorials/pll-recognition";
import { comparisons, cue, introductions } from "@/lib/tutorials/pll-recognition-notes";

const palette = getFaceHexColors(DEFAULT_ORIENTATION);
const colors = getFaceColors(DEFAULT_ORIENTATION);

type Props = { locale: Locale };
type DiagramProps = Props & { code: string; mark?: number[]; offset?: number };
type ReadingProps = Props & { title: string; children: ReactNode };

function colorNames(code: string, locale: Locale) {
  return Array.from(code, letter => {
    const color = colors[letter as CubeFace];
    return locale === "zh" ? COLOR_LABEL[color] : color;
  });
}

function Cube({ code, locale }: DiagramProps) {
  const ready = useClientReady();
  // Only the top and the two visible rows are drawn in last-layer mode.
  const facelets = "U".repeat(9) + code.slice(3) + "X".repeat(6) + code.slice(0, 3);
  return (
    <FormulaCubeImage
      className="pll-cube"
      displayMode="last-layer"
      facelets={facelets}
      faceColors={palette}
      cubeStyle={ready ? undefined : DEFAULT_CUBE_STYLE}
      title={colorNames(code, locale).join(" ")}
    />
  );
}

function Strip({ code, locale, mark = [], offset = 0 }: DiagramProps) {
  const names = colorNames(code, locale);
  return (
    <span className="pll-strip" role="img" aria-label={names.join(" ")}>
      {Array.from(code, (letter, i) => (
        <span key={i} data-face={letter} data-mark={mark.includes(i + offset) || undefined}
          style={{ backgroundColor: palette[letter as CubeFace] }} aria-hidden="true">
          <span className="pll-color">{locale === "zh" ? names[i] : names[i][0].toUpperCase()}</span>
          <span className="pll-code">{letter}</span>
        </span>
      ))}
    </span>
  );
}

function Pair({ code, locale, mark }: DiagramProps) {
  return (
    <span className="pll-pair">
      <Strip code={code.slice(0, 3)} locale={locale} mark={mark} />
      <Strip code={code.slice(3)} locale={locale} mark={mark} offset={3} />
    </span>
  );
}

export function frontTitle(shape: Shape, locale: Locale) {
  return locale === "zh" ? "正面" + terms[shape].zh : "Front: " + terms[shape].en;
}

const examples: Record<Feature, [string, number[]]> = {
  bar: ["FFFRBR", [0, 1, 2]], headlight: ["FFFRBR", [3, 5]],
  inner: ["FFFRRB", [3, 4]], outer: ["FFFRBB", [4, 5]], mixed: ["FFFRLB", [3, 4, 5]],
  bookend: ["FRRBBF", [0, 5]], checker: ["FRFRFR", []],
};

function Axis({ shape, side, locale }: Props & { shape: Shape; side: "front" | "right" }) {
  const view = views.find(row => row[side] === shape)!;
  const label = terms[shape][locale];
  const short = locale === "zh" ? ["整条", "车灯", "内侧", "外侧", "各异"] : ["Bar", "Ends", "Inner", "Outer", "Mixed"];
  return (
    <span className="pll-axis" aria-label={label}>
      <Strip code={side === "front" ? view.code.slice(0, 3) : view.code.slice(3)} locale={locale} />
      <span>{label}</span><span>{short[shapes.indexOf(shape)]}</span>
    </span>
  );
}

export const Reading = memo(function Reading({ locale, title, children }: ReadingProps) {
  const zh = locale === "zh";
  return (
    <>
      <section id="reading" className="tutorial-markdown" tabIndex={-1}>
        <header className="tutorial-article-header">
          <h1>{title}</h1>
          {children}
        </header>
        <figure className="pll-example">
          <Cube code="FFFRBR" locale={locale} />
          <ArrowRight size={22} strokeWidth={1.6} aria-hidden="true" />
          <div><Strip code="FFF" locale={locale} />{zh ? "正面" : "Front"}</div>
          <div><Strip code="RBR" locale={locale} />{zh ? "右面" : "Right"}</div>
          <figcaption><a href="#pll-ua">Ua</a>{zh ? "正面整条，右面车灯。" : "A front bar and headlights on the right."}</figcaption>
        </figure>
        <p>{zh
          ? "对色指还原后相对两面的颜色。图中绿与蓝相对，橙与红相对。配色不同也可以按同色、邻色和对色来辨认。"
          : "Opposite colors face away from each other on a solved cube. Here green is opposite blue, and orange is opposite red. With other color schemes, compare matching, adjacent and opposite colors."}</p>
      </section>
      <section id="features" className="tutorial-markdown" tabIndex={-1}>
        <h2>{zh ? "特征图解" : "Visual glossary"}</h2>
        {features.map(id => {
          const [code, mark] = examples[id];
          return (
            <a key={id} className="pll-feature" href={"#q=" + encodeURIComponent(terms[id][locale])}>
              <strong>{terms[id][locale]}</strong>
              <Pair code={code} locale={locale} mark={mark} />
              <span>{descriptions[id][locale]}</span>
              <ChevronRight size={17} aria-hidden="true" />
            </a>
          );
        })}
      </section>
      <section id="patterns" className="tutorial-markdown" tabIndex={-1}>
        <h2>{zh ? "图案对照" : "Pattern index"}</h2>
        <p>{zh ? "左列看正面，上排看右面。点交叉处的视角数查看对应图例。" : "Find the front pattern on the left and the right pattern across the top. Select a count to see those views."}</p>
        <table className="pll-matrix">
          <thead><tr>
            <th className="pll-axes">
              <span>{zh ? "右面" : "Right"}<ArrowRight size={12} /></span>
              <span>{zh ? "正面" : "Front"}<ArrowDown size={12} /></span>
            </th>
            {shapes.map(right => <th scope="col" key={right}><Axis shape={right} side="right" locale={locale} /></th>)}
          </tr></thead>
          <tbody>
            {shapes.map(front => (
              <tr key={front}>
                <th scope="row"><a href={"#front-" + front} aria-label={frontTitle(front, locale)}>
                  <Axis shape={front} side="front" locale={locale} />
                </a></th>
                {shapes.map(right => {
                  const query = zh ? "正面" + terms[front].zh + " 右面" + terms[right].zh
                    : "Front " + terms[front].en + " Right " + terms[right].en;
                  return (
                    <td key={right}><a aria-label={query} href={"#q=" + encodeURIComponent(query)}>
                      {views.filter(view => view.front === front && view.right === right).length}
                    </a></td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
});

export const PatternTables = memo(function PatternTables({ locale, rows = views }: Props & { rows?: View[] }) {
  const zh = locale === "zh";
  const filtered = rows !== views;
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState<View | null>(null);
  const enlarged = zoom && cue(zoom, locale);
  const tables = shapes.map(front => {
    const group = rows.filter(view => view.front === front);
    if (!group.length) return null;
    const heading = frontTitle(front, locale);
    return (
      <section key={front} className="tutorial-markdown pll-group" tabIndex={-1} id={"front-" + front}>
        <h2>{heading}</h2>
        {!filtered && <p>{introductions[front][locale]}</p>}
        <table className="pll-table" aria-label={heading}>
          <thead>
            <tr>
              <th scope="col">{zh ? "顶层图" : "Top layer"}</th>
              <th scope="col">{zh ? "正面" : "Front"}</th>
              <th scope="col">{zh ? "右面" : "Right"}</th>
              <th scope="col">{zh ? "右面特征" : "Right pattern"}</th>
              <th scope="col">PLL</th>
              <th scope="col">{zh ? "识别依据" : "Recognition cue"}</th>
            </tr>
          </thead>
          <tbody>
            {group.map(view => {
              const { code, right } = view;
              const { text, mark } = cue(view, locale);
              return (
                <tr key={code} data-code={code}>
                  <td>
                    <button className="pll-zoom" type="button" aria-haspopup="dialog"
                      aria-label={(zh ? "放大顶层图 " : "Enlarge top layer ") + caseLabel(view, locale) + " " + colorNames(code, locale).join(" ")}
                      onClick={() => { setZoom(view); dialog.current?.showModal(); }}>
                      <Cube code={code} locale={locale} />
                    </button>
                  </td>
                  <td><Strip code={code.slice(0, 3)} locale={locale} mark={mark} /></td>
                  <td><Strip code={code.slice(3)} locale={locale} mark={mark} offset={3} /></td>
                  <td><span className="pll-mobile-right">{zh ? "右面" : "Right: "}</span>{terms[right][locale]}</td>
                  <th scope="row"><a href={"#" + view.id}>{caseLabel(view, locale)}</a></th>
                  <td>{text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    );
  });
  return <>
    {tables}
    <dialog ref={dialog} className="pll-dialog" aria-label={zh ? "顶层图" : "Top layer"}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div>
        <div className="pll-split">
          <strong>{zoom && caseLabel(zoom, locale)}</strong>
          <button type="button" aria-label={zh ? "关闭" : "Close"} onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        {zoom && enlarged && <div className="pll-enlarged">
          <Cube code={zoom.code} locale={locale} />
          <Pair code={zoom.code} locale={locale} mark={enlarged.mark} />
          <p>{enlarged.text}</p>
        </div>}
      </div>
    </dialog>
  </>;
});

export function CaseEntry({ item, locale }: Props & { item: { id: string; name: string } }) {
  const zh = locale === "zh";
  const { id, name } = item;
  const entryViews = views.filter(view => view.id === id);
  if (id === "pll-z") entryViews.sort((a, b) => Number(b.matches.has("checker-6")) - Number(a.matches.has("checker-6")));
  const related = comparisons.find(group => group.names.includes(name));
  const otherNames = related?.names.filter(other => other !== name) ?? [];
  return (
    <div className="pll-entry">
      <div className="pll-split">
        <h1>{id === "pll-skip" ? caseLabel(item, locale) : name + " Perm"}</h1>
        {id !== "pll-skip" && <Link className="pll-link" href={localizedPath(formulaPath("pll", id), locale)}>
          {zh ? "查看公式" : "Algorithm"}<ArrowUpRight size={18} />
        </Link>}
      </div>
      {id === "pll-z" && <p>{zh ? "Z 有两种视角，两面都是车灯。" : "Both views of Z have headlights on both faces."}</p>}
      <div className="pll-entry-views">
        {entryViews.map(view => {
          const { front, right, code } = view;
          const { text, mark } = cue(view, locale);
          const heading = view.matches.has("checker-6") ? terms["checker-6"][locale]
            : id === "pll-z" || id === "pll-h" ? (zh ? "四色双车灯" : "Headlights in four colors")
            : frontTitle(front, locale) + (zh ? "，右面" : ", right: ") + terms[right][locale];
          return (
            <figure key={code} data-code={code}>
              <h2>{heading}</h2>
              <Cube code={code} locale={locale} />
              <Pair code={code} locale={locale} mark={mark} />
              <figcaption>{text}</figcaption>
            </figure>
          );
        })}
      </div>
      {related && <section className="tutorial-markdown pll-compare">
        <h2>
          {zh ? "与 " : "Compare with "}
          {otherNames.map((other, i) => <span key={other}>
            {i > 0 && (zh ? "、" : ", ")}<a href={"#pll-" + other.toLowerCase()}>{other}</a>
          </span>)}
          {zh && " 的区别"}
        </h2>
        <p>{related[locale]}</p>
      </section>}
    </div>
  );
}
