"use client";

import { Fragment, useState } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { TutorialStaticCube } from "@/components/tutorials/tutorial-static-cube";
import { MoveToken } from "@/components/ui/move-token";
import type { CubeRoutes, RouteCell } from "@/lib/tutorials/cube-routes";

function RouteCube({ cell }: { cell: RouteCell }) {
  const { faceColors, orientation } = useCubeAppearance();
  return (
    <>
      <div className="route-cube">
        <TutorialStaticCube
          formulaFacelets={cell.facelets}
          cameraDistance={6.4}
          cameraLatitude={cell.cameraLatitude}
          cameraLongitude={cell.cameraLongitude}
          faceColors={faceColors}
          orientation={orientation}
          highlight={cell.highlight}
          sizes="126px"
        />
      </div>
      <span>
        {cell.label.split(" · ").map((part, index) => (
          <Fragment key={index}>{index > 0 && <span className="route-separator"> · </span>}{part}</Fragment>
        ))}
      </span>
    </>
  );
}

function RouteArrows({ cell, path }: { cell: RouteCell; path: Set<string> }) {
  const dim = (id: string) => path.size > 0 && !path.has(id);
  const inactive = cell.incoming.every(edge => dim(edge.id));
  const elbow = cell.incoming.some(edge => edge.move.includes(" ")) ? 74 : 52;
  return (
    <div className="route-arrows" aria-hidden="true" data-dim={inactive}
      style={{ gridColumn: cell.column * 2 - 2, gridRow: `${cell.row} / span ${cell.span}` }}>
      {cell.incoming.map(({ id, offset, move }) => {
        const y = 100 * offset / cell.span;
        const bend = Math.min(8, Math.abs(50 - y) / 2) * Math.sign(50 - y);
        const line = y === 50 ? "M0 50 H100" :
          `M0 ${y} H${elbow - 10} Q${elbow} ${y} ${elbow} ${y + bend} V${50 - bend} Q${elbow} 50 ${elbow + 10} 50 H100`;
        return (
          <div key={id} data-dim={!inactive && dim(id)}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={line} vectorEffect="non-scaling-stroke" />
            </svg>
            <span style={{ top: `${y}%`, width: cell.incoming.length === 1 ? "100%" : `${elbow - 8}%` }}>
              {move.includes(" ") ? (
                <span className="route-formula">
                  {move.split(/ (?=\(|\* )/).map((part, index) => (
                    <Fragment key={index}>{index > 0 && " "}<span>{part}</span></Fragment>
                  ))}
                </span>
              ) : <MoveToken move={move} />}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function routeGrid({ columns, cells }: CubeRoutes["groups"][number]) {
  // Keep short moves compact on phones; longer formulas need room before a merge.
  const gaps = Array<number>(columns - 1).fill(32);
  for (const cell of cells) {
    const index = cell.column - 2;
    for (const edge of cell.incoming) {
      const width = edge.move.length <= 2 ? 22 : edge.move.length * 12 + 12;
      const scale = cell.incoming.length === 1 ? 1 : edge.move.includes(" ") ? 1.6 : 2;
      gaps[index] = Math.max(gaps[index], Math.ceil(width * scale));
    }
  }
  const cube = "minmax(48px, 22fr)";
  const tracks = gaps.map(width => `${cube} minmax(min(${width}px, var(--route-gap-limit)), 17fr)`);
  return { gridTemplateColumns: [...tracks, cube].join(" ") };
}

export function TutorialCubeRoutes({ title, caption, groups }: CubeRoutes) {
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const nodes = new Map(groups.flatMap(group => group.cells.map(cell => [cell.id, cell] as const)));
  const path = new Set<string>();
  let current = preview ?? selected;
  while (current) {
    path.add(current);
    current = nodes.get(current)?.next ?? null;
  }

  function position(cell: RouteCell) {
    const { id, next } = cell;
    const props = {
      className: "route-position",
      style: { gridColumn: cell.column * 2 - 1, gridRow: `${cell.row} / span ${cell.span}` },
      "data-dim": path.size > 0 && !path.has(id),
    };
    if (!next) return <div {...props}><RouteCube cell={cell} /></div>;
    return (
      <button
        {...props}
        type="button"
        aria-label={`${cell.label}, ${cell.moves}`}
        aria-pressed={selected === id}
        onPointerEnter={event => { if (event.pointerType === "mouse") setPreview(id); }}
        onPointerLeave={() => setPreview(null)}
        onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setPreview(id); }}
        onBlur={() => setPreview(null)}
        onClick={() => {
          setPreview(null);
          setSelected(selected === id ? null : id);
        }}
      >
        <RouteCube cell={cell} />
      </button>
    );
  }

  return (
    <figure className="tutorial-cube-routes" aria-label={title}>
      {groups.map(group => (
        <div className="cube-route" data-columns={group.columns} key={group.cells[0].id} style={routeGrid(group)}>
          {group.cells.map(cell => (
            <Fragment key={cell.id}>
              {position(cell)}
              {cell.incoming.length > 0 && <RouteArrows cell={cell} path={path} />}
            </Fragment>
          ))}
        </div>
      ))}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
