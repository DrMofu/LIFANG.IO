export const fingerMarkerWidth = 24;

// Markers are positioned by contact time. Long regrips can leave a fast
// sequence crowded even when the average spacing is generous.
export function fingerTimelineWidth(times: readonly number[], duration: number) {
  let width = times.length * 32;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    if (gap > 0) width = Math.max(width, fingerMarkerWidth * duration / gap);
  }
  return Math.ceil(width);
}
