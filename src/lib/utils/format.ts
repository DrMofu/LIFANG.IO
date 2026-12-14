function roundedCentiseconds(ms: number) {
  return Math.round(ms / 10);
}

export function fmtTime(ms: number | null) {
  if (ms == null) return "--.--";
  const totalCentiseconds = roundedCentiseconds(Math.max(0, ms));
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const centiseconds = totalCentiseconds % 100;
  const secondsWithFraction = `${String(totalSeconds % 60).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
  if (totalSeconds < 60) return secondsWithFraction;
  return `${Math.floor(totalSeconds / 60)}:${secondsWithFraction}`;
}

export function fmtSeconds(ms: number) {
  return (roundedCentiseconds(ms) / 100).toFixed(2);
}

export function fmtShort(ms: number | null) {
  if (ms == null) return "—";
  return `${fmtSeconds(ms)}s`;
}

export function fmtClock(date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
