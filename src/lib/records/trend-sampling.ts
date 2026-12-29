// Sample for display only. All indexes refer to the original chronological
// series, including gaps. Keep endpoints, extrema and a middle observation.
export function trendSamples(values: readonly (number | null)[], width: number, pinned = -1) {
  const stride = Math.ceil(values.length / Math.max(1, Math.floor(width / 4)));
  const indexes: number[] = [];
  for (let start = 0; start < values.length; start += stride) {
    const end = Math.min(values.length, start + stride);
    let min = -1, max = -1, middle = -1;
    const center = (start + end - 1) / 2;
    for (let i = start; i < end; i++) {
      const v = values[i];
      if (v === null) continue;
      if (min < 0 || v < values[min]!) min = i;
      if (max < 0 || v >= values[max]!) max = i;
      if (middle < 0 || Math.abs(i - center) < Math.abs(middle - center)) middle = i;
    }
    if (min < 0) continue;
    const keep = new Set([min, max, middle]);
    if (start === 0 && values[0] !== null) keep.add(0);
    if (end === values.length && values[end - 1] !== null) keep.add(end - 1);
    if (pinned >= start && pinned < end && values[pinned] !== null) keep.add(pinned);
    indexes.push(...Array.from(keep).sort((a, b) => a - b));
  }
  return indexes;
}
