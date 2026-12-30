import { memo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { FormulaCubeImage, FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useClientReady } from "@/lib/browser/client-ready";
import { COLOR_LABEL, DEFAULT_ORIENTATION, getFaceColors, getFaceHexColors } from "@/lib/cube/cube-appearance";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { DEFAULT_CUBE_STYLE } from "@/lib/cube/cube-style";
import { FORMULA_CATALOG, type FormulaArrow } from "@/lib/formulas/formulas-data";
import { formulaPath } from "@/lib/formulas/formula-routes";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import {
  caseLabel, descriptions, pllGuides, index, pllUi, pllCasePath, pllObservations, relations, shapes, terms, views, type Shape, type View,
} from "@/lib/tutorials/pll-recognition";
import { comparisons, cue, headlightDiagram, type RecognitionLink } from "@/lib/tutorials/pll-recognition-notes";
import { PllText } from "./tutorial-pll-tags";

const palette = getFaceHexColors(DEFAULT_ORIENTATION);
const colors = getFaceColors(DEFAULT_ORIENTATION);

type Props = { locale: Locale };
type DiagramProps = Props & { code: string; mark?: readonly number[]; offset?: number };
export type PllArticle = { lead: ReactNode; intro: ReactNode; featureIntro: ReactNode };
type ReadingProps = Props & { title: string; article: PllArticle };

type PllCase = { id: string; name: string };

function caseTitle(item: PllCase, locale: Locale) {
  return pllUi[locale].caseTitle.replace("{name}", item.name);
}

export function PllCaseLink({ item, locale, active }: Props & { item: PllCase; active?: boolean }) {
  if (item.id === "pll-skip") return caseLabel(item, locale);
  return (
    <Link href={localizedPath(pllCasePath(item.id), locale)} data-tooltip={caseTitle(item, locale)}
      prefetch={false} scroll={false} className={active ? "is-active" : undefined}
      aria-current={active ? "page" : undefined}>
      {item.name}
    </Link>
  );
}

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
          style={{ backgroundColor: `var(--sticker-mask, ${palette[letter as CubeFace]})` }} aria-hidden="true">
          <span className="pll-color">{locale === "zh" ? names[i] : names[i][0].toUpperCase()}</span>
          <span className="pll-code">{letter}</span>
        </span>
      ))}
    </span>
  );
}

// In the strip's 158-unit coordinate system each face is 73 units wide, with a 12-unit seam.
const centers = [11, 36.5, 62, 96, 121.5, 147];
// In Y the two cross-face matches would intersect. Put one on each side of the strip.
function upper(link: RecognitionLink, links: RecognitionLink[]) {
  return link.kind === "headlight" || link.kind === "bookend" ||
    (link.kind === "match" && link.from === 0 && !links.some(other => other.kind === "headlight"));
}

function Connectors({ links, above = false }: { links: RecognitionLink[]; above?: boolean }) {
  if (!links.length) return null;
  const bracket = links.find(link => link.kind === "checker");
  const arcs = links.filter(link => link.kind !== "checker");
  const depth = (link: RecognitionLink) => {
    if (arcs.some(b => b !== link && link.from <= b.from && b.to <= link.to)) return 24;
    return link.to - link.from === 1 ? 8 : link.kind === "bookend" ? 14 : 11;
  };
  const bottom = arcs.length ? Math.max(...arcs.map(depth)) + 7 : 2;
  const height = bottom + (bracket ? 13 : 0);
  return (
    <svg className={above ? "pll-over" : "pll-under"} viewBox={`0 0 158 ${height}`}
      height={height} preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <g transform={above ? `translate(0 ${height}) scale(1 -1)` : undefined}>
        {arcs.map(link => {
          const x1 = centers[link.from], x2 = centers[link.to];
          const y = 5 + depth(link) * 4 / 3;
          return <g key={link.from + "-" + link.to} data-recognition={link.kind}>
            <path strokeDasharray={link.kind === "match" ? "3 4" : undefined} d={`M${x1} 5 C${x1 + 8} ${y} ${x2 - 8} ${y} ${x2} 5`} />
            <circle cx={x1} cy="5" r="1.6" stroke="none" fill="currentColor" />
            <circle cx={x2} cy="5" r="1.6" stroke="none" fill="currentColor" />
          </g>;
        })}
        {bracket && <path data-recognition="checker"
          d={`M${centers[bracket.from] - 10} ${bottom + 3} v7 H${centers[bracket.to] + 10} v-7`} />}
      </g>
    </svg>
  );
}

function Pair({ code, locale, mark, links = [] }: DiagramProps & { links?: RecognitionLink[] }) {
  return (
    <span className="pll-pair">
      <Connectors links={links.filter(link => upper(link, links))} above />
      <Strip code={code.slice(0, 3)} locale={locale} mark={mark} />
      <Strip code={code.slice(3)} locale={locale} mark={mark} offset={3} />
      <Connectors links={links.filter(link => !upper(link, links))} />
    </span>
  );
}

function englishPattern(shape: Shape, side: "left" | "right") {
  const pattern = shape === "mixed" ? pllUi.en.differentColors : terms[shape].en;
  return (side === "left" ? pllUi.en.patternLeft : pllUi.en.patternRight).replace("{pattern}", pattern);
}

// The query parser and existing shared links use the side as a prefix.
export function patternChip(word: string) {
  for (const shape of shapes) {
    if (word === "Left " + terms[shape].en) return englishPattern(shape, "left");
    if (word === "Right " + terms[shape].en) return englishPattern(shape, "right");
  }
  return word;
}

export function frontTitle(shape: Shape, locale: Locale) {
  return pllGuides[locale].sections[shape].title;
}

const examples = [
  { id: "adjacent", code: "FLFRBR", mark: [4, 5] },
  { id: "opposite", code: "FBFRLR", mark: [4, 5] },
  { id: "headlight", code: "FFFRBR", mark: [3, 5] },
  { id: "adjacent-headlight", code: "FFFRBR", mark: [3, 4, 5] },
  { id: "opposite-headlight", code: "FFFRLR", mark: [3, 4, 5] },
  { id: "bookend", code: "FRRBBF", mark: [0, 5] },
  { id: "colors-3", code: "FBFRFR", mark: [0, 1, 2, 3, 4, 5] },
  { id: "colors-4", code: "FBFRLR", mark: [0, 1, 2, 3, 4, 5] },
  { id: "block-2", code: "FFRBBF", mark: [0, 1, 3, 4] },
  { id: "inner", code: "FFFRRB", mark: [3, 4] },
  { id: "outer", code: "FFFRBB", mark: [4, 5] },
  { id: "bar", code: "FFFRLB", mark: [0, 1, 2] },
  { id: "mixed", code: "FFFRLB", mark: [3, 4, 5] },
  { id: "checker-4", code: "FBRBRF", mark: [1, 2, 3, 4] },
  { id: "checker-5", code: "FRFRFB", mark: [0, 1, 2, 3, 4] },
  { id: "checker-6", code: "FRFRFR", mark: [0, 1, 2, 3, 4, 5] },
] as const;

function Glossary({ locale }: Props) {
  return examples.map(example => {
    const { id, code, mark } = example;
    const kind = ["bar", "block-2", "inner", "outer"].includes(id) ? "block"
      : id.startsWith("checker-") ? "checker" : id;
    const relation = id === "opposite" || id === "adjacent";
    const links: RecognitionLink[] = kind === "opposite" || kind === "adjacent" ||
      kind === "headlight" || kind === "bookend" || kind === "checker"
      ? [{ kind, from: mark[0], to: mark[mark.length - 1] }] : [];
    if (id === "adjacent-headlight" || id === "opposite-headlight") {
      links.push(...headlightDiagram(code).links);
    }
    const title = (relation ? relations[id] : terms[id])[locale];
    const description = relation ? relations[id].description : descriptions[id];
    const content = <>
      <strong><PllText>{title}</PllText></strong>
      <span className="pll-glossary-diagram" data-recognition={kind}>
        <Pair code={code} locale={locale} mark={mark} links={links} />
      </span>
      <span>{description[locale]}</span>
    </>;
    return relation
      ? <div key={id} className="pll-feature">{content}</div>
      : <a key={id} className="pll-feature" href={"#q=" + encodeURIComponent(title)}>
          {content}<ChevronRight size={17} aria-hidden="true" />
        </a>;
  });
}

export const Reading = memo(function Reading({ locale, title, article }: ReadingProps) {
  const guide = pllGuides[locale];
  const hPerm = index.find(item => item.id === "pll-h")!;
  return (
    <>
      <section id="reading" className="tutorial-markdown" tabIndex={-1}>
        <header className="tutorial-article-header">
          <h1>{title}</h1>
          {article.lead}
        </header>
        {article.intro}
        <CaseViews item={hPerm} locale={locale} example />
        {article.featureIntro}
      </section>
      <section id="features" className="tutorial-markdown" tabIndex={-1}>
        <h2>{guide.features}</h2>
        <Glossary locale={locale} />
      </section>
    </>
  );
});

export const PatternTables = memo(function PatternTables({ locale, rows = views }: Props & { rows?: View[] }) {
  const ui = pllUi[locale];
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
        <h2><PllText>{heading}</PllText></h2>
        {!filtered && <p><PllText>{pllGuides[locale].sections[front].intro}</PllText></p>}
        <table className="pll-table" aria-label={heading}>
          <thead>
            <tr>
              <th scope="col">{ui.topLayer}</th>
              <th scope="col">{ui.left}</th>
              <th scope="col">{ui.right}</th>
              <th scope="col">{ui.rightPattern}</th>
              <th scope="col">{ui.pll}</th>
              <th scope="col">{ui.cue}</th>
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
                      aria-label={ui.enlarge + caseLabel(view, locale) + " " + colorNames(code, locale).join(" ")}
                      onClick={() => { setZoom(view); dialog.current?.showModal(); }}>
                      <Cube code={code} locale={locale} />
                    </button>
                  </td>
                  <td><Strip code={code.slice(0, 3)} locale={locale} mark={mark} /></td>
                  <td><Strip code={code.slice(3)} locale={locale} mark={mark} offset={3} /></td>
                  <td><span><span className="pll-mobile-right">{ui.rightPrefix}</span><PllText>{terms[right][locale]}</PllText></span></td>
                  <th scope="row"><PllCaseLink item={view} locale={locale} /></th>
                  <td><span><PllText>{text}</PllText></span></td>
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
    <dialog ref={dialog} className="pll-dialog" aria-label={ui.topLayer}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div>
        <div className="pll-split">
          <strong>{zoom && caseLabel(zoom, locale)}</strong>
          <button type="button" aria-label={ui.close} onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        {zoom && enlarged && <div className="pll-enlarged">
          <Cube code={zoom.code} locale={locale} />
          <Pair code={zoom.code} locale={locale} mark={enlarged.mark} links={enlarged.links} />
          <p><PllText>{enlarged.description}</PllText></p>
        </div>}
      </div>
    </dialog>
  </>;
});

const sideLabels = [[100, 222], [223, 98], [100, -26], [-23, 98]];

function ObservationDiagram({ corner, facelets, arrows, locale }: Props & {
  corner: number; facelets: string; arrows?: FormulaArrow[];
}) {
  // Rotate only the field of view. The formula, labels and eye stay upright.
  const angle = -90 * corner;
  const labels = [pllUi[locale].left, pllUi[locale].right];
  return (
    <div className="pll-observation" data-corner={corner}>
      <FormulaTopViewImage facelets={facelets} faceColors={palette} arrows={arrows} transparentBackground />
      <svg viewBox="-50 -50 300 300" aria-hidden="true">
        <g transform={`rotate(${angle} 100 98)`} fill="currentColor">
          <g stroke="currentColor" strokeLinecap="round" fill="none">
            <path d="M46 186 218 216 188 44" strokeWidth="2.4" opacity=".8" />
            <path d="M46 186H154M188 44V152" strokeWidth="5.5" />
          </g>
          <g transform={`translate(218 216) rotate(${-angle})`}>
            <path d="M-22 0C-10 -21 10 -21 22 0C10 21 -10 21 -22 0Z" fill="var(--surface)"
              stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
            <circle r="8.5" />
            <circle cx="-2.6" cy="-3.2" r="2.55" fill="var(--surface)" />
          </g>
        </g>
        {labels.map((label, i) => {
          const [x, y] = sideLabels[(corner + i) % 4];
          return <text key={label} x={x} y={y + 6} textAnchor="middle" fill="currentColor">{label}</text>;
        })}
      </svg>
    </div>
  );
}

function CaseViews({ item, locale, example = false }: Props & { item: typeof index[number]; example?: boolean }) {
  const ui = pllUi[locale];
  const formula = FORMULA_CATALOG.pll.items.find(entry => entry.id === item.id)!;
  const variant = formula.algos?.[0];
  const facelets = (variant?.facelets ?? formula.facelets)!;
  const arrows = variant?.arrows ?? formula.arrows;
  const entryViews = pllObservations(item, facelets);
  return (
    <div className="pll-entry-views">
      {(example ? entryViews.slice(0, 1) : entryViews).map(({ view, corner, stickers }, i) => {
        const caption = cue(view, locale, true);
        const { description, mark, links } = caption;
        return (
          <figure key={view.code} data-code={view.code}>
            {example
            ? <div>{pllGuides[locale].example}<PllCaseLink item={item} locale={locale} />{ui.exampleSuffix}{ui.viewTitles[0]}</div>
            : <h2>{ui.viewTitles[i]}</h2>}
            <ObservationDiagram corner={corner} facelets={facelets} arrows={arrows} locale={locale} />
            <Pair code={stickers} locale={locale} mark={mark} links={links} />
            <figcaption><PllText>{description}</PllText></figcaption>
          </figure>
        );
      })}
    </div>
  );
}

export function CaseEntry({ item, locale }: Props & { item: typeof index[number] }) {
  const ui = pllUi[locale];
  const { id, name } = item;
  const related = comparisons.filter(group => group.names.includes(name));
  return (
    <div className="pll-entry">
      <div className="pll-split">
        <h1>{caseTitle(item, locale)}</h1>
        <Link className="pll-link" href={localizedPath(formulaPath("pll", id), locale)}>
          {ui.algorithm}<ArrowUpRight size={18} />
        </Link>
      </div>
      <CaseViews item={item} locale={locale} />
      <section className="tutorial-markdown pll-compare">
        <h2>{ui.comparison}</h2>
        {related.map(group => (
          <table key={group.zh}>
            <colgroup><col /><col /></colgroup>
            <thead><tr><th colSpan={2}><PllText>{group[locale]}</PllText></th></tr></thead>
            <tbody>
              {group.rows.map(row => {
                const target = index.find(entry => entry.name === row.name)!;
                const label = caseLabel(target, locale);
                return (
                  <tr key={row.code}>
                    <th scope="row">{target.id === id ? label : <PllCaseLink item={target} locale={locale} />}</th>
                    <td>
                      <div className="pll-compare-detail">
                        <Pair code={row.code} mark={row.mark} links={row.links} locale={locale} />
                        <span><PllText>{row[locale]}</PllText></span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </section>
    </div>
  );
}
