export function BackupGraphic({ side, className }: { side?: "local" | "cloud"; className?: string }) {
  const viewBox = side === "local" ? "-8 0 104 104" : side === "cloud" ? "142 0 104 104" : "0 0 244 104";
  const face = Array.from({ length: 9 }, (_, i) => (
    <rect key={i} x={(i % 3) * 12} y={Math.floor(i / 3) * 12} width="10.5" height="10.5" rx="2" />
  ));
  return (
    <svg className={className} viewBox={viewBox} aria-hidden="true">
      <g fill="currentColor">
        {side !== "cloud" && <>
          <g transform="matrix(1 .5 -1 .5 44 12)">{face}</g>
          <g transform="matrix(1 .5 0 1 8 31)" opacity=".35">{face}</g>
          <g transform="matrix(1 -.5 0 1 45.5 48.25)" opacity=".68">{face}</g>
          <ellipse cx="44" cy="92" rx="28" ry="3" opacity=".09" />
        </>}
        {side !== "local" && <ellipse cx="194" cy="92" rx="34" ry="3" opacity=".09" />}
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {!side && <>
          <path d="M94 38q26-18 53 0m0 26q-26 18-53 0" strokeDasharray="3 6" opacity=".65" />
          <path d="m139 40 9-2-2-9m-45 33-9 2 2 9" />
        </>}
        {side !== "local" && <>
          <path d="M176 76a19 19 0 0 1-3-38 26 26 0 0 1 51 6 16 16 0 0 1-1 32Z"
            fill="currentColor" fillOpacity=".12" strokeWidth="3" />
          <path d="M184 40a15 15 0 0 1 14-11" opacity=".45" />
        </>}
      </g>
    </svg>
  );
}
