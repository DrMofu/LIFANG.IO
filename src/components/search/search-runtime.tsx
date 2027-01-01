import { memo, useMemo } from "react";
import { Bluetooth, CalendarCheck, Cloud, FolderOpen, UserRound, House, ListFilter, Shuffle, Timer, Rotate3D } from "lucide-react";
import { FormulaCubeImage, FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { NavIcon } from "@/components/shell/nav-icon";
import { TrainerPhaseIcon } from "@/components/trainer/trainer-phase-icon";
import { DEFAULT_ORIENTATION, getFaceHexColors } from "@/lib/cube/cube-appearance";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { withoutLocale } from "@/lib/i18n/i18n";
import { NAV } from "@/lib/search/navigation";
import type { Diagram, Entry } from "@/lib/search/types";
export { prepare, search } from "@/lib/search/match";

const colors = getFaceHexColors(DEFAULT_ORIENTATION);
const center = (position: number) => 6 + position * 12 + (position >= 3 ? 4 : 0);

// Match the tutorial's two three-sticker faces, including the gap at the seam.
function StickerStrip({ code, mark = [], links = [] }: Diagram) {
  return (
    <svg className="gs-strip" viewBox="0 0 76 32" fill="none" aria-hidden>
      {Array.from(code, (face, i) => (
        <rect
          key={i}
          x={center(i) - 5.5}
          y="10.5"
          width="11"
          height="11"
          rx="2.4"
          fill={colors[face as CubeFace]}
          stroke="#192337"
          strokeWidth="1.1"
        />
      ))}
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {mark.map((i) => (
          <path key={i} d={`M${center(i) - 3} 25h6`} />
        ))}
        {links.map(({ kind, from, to }, i) => {
          const x = center(from),
            y = center(to);
          if (kind === "checker") return <path key={i} d={`M${x - 4} 24v3H${y + 4}v-3`} />;
          const above = kind === "headlight" || kind === "bookend";
          return (
            <path
              key={i}
              d={`M${x} ${above ? 8 : 24} Q${(x + y) / 2} ${above ? -2 : 34} ${y} ${above ? 8 : 24}`}
            />
          );
        })}
      </g>
    </svg>
  );
}

const practiceIcons: Record<string, React.ReactNode> = {
  "/practice?entry=daily": <CalendarCheck size={19} />,
  "/practice?entry=timer": <Timer size={19} />,
  "/practice?entry=smart-cube": <Bluetooth size={19} />,
  "/practice?entry=scramble": <Shuffle size={19} />,
  "/practice?entry=free": <Rotate3D size={19} />,
};

export const Preview = memo(function Preview({ entry }: { entry: Entry }) {
  const { orientation, faceColors } = useCubeAppearance();
  const topColors = useMemo(() => getFaceHexColors(orientation, "cubing-js"), [orientation]);
  if (entry.diagram?.code) return <StickerStrip {...entry.diagram} />;
  if (entry.phase) return <TrainerPhaseIcon phase={entry.phase} />;
  if (entry.facelets)
    return entry.top ? (
      <FormulaTopViewImage
        facelets={entry.facelets}
        faceColors={topColors}
        arrows={entry.arrows}
        transparentBackground
      />
    ) : (
      <FormulaCubeImage facelets={entry.facelets} faceColors={faceColors} />
    );
  const path = withoutLocale(entry.href);
  if (path === "/") return <House size={19} />;
  if (path === "/settings?panel=account") return <UserRound size={19} />;
  if (path === "/settings?panel=backup") return <Cloud size={19} />;
  if (path === "/settings?panel=archives") return <FolderOpen size={19} />;
  if (path.includes("#q=")) return <ListFilter size={20} />;
  if (practiceIcons[path]) return practiceIcons[path];
  const nav = NAV.find((item) => item.href === path);
  return <NavIcon name={nav?.icon ?? (entry.group === "tutorial" ? "tutorials" : "cube")} />;
});
