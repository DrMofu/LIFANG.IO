import { getDailyLevelExcludedSolveIndexes, type DailyLevelEntry } from "@/lib/records/solve-history";
import { fmtSeconds } from "@/lib/utils/format";

const classic = {
  paper: "#ffffff", tint: "#eef4ff", ink: "#102141", muted: "#536a90", line: "#d4e0f4",
  accent: "#246bf8", stripe: "#246bf8", start: "#063ed7", end: "#2984ff",
  result: "#ffffff", excluded: "#b9ceff",
};
const night = {
  paper: "#1d1d1f", tint: "#242427", ink: "#ebedef", muted: "#c2c4c7", line: "#404145",
  accent: "#d1d3d7", stripe: "#707178", start: "#303136", end: "#575961",
  result: "#f7f8fa", excluded: "#aeb1b9",
};

const timer = '"LiFang Timer", Inter, sans-serif';
const ui = "Inter, system-ui, sans-serif";

export async function loadPosterAssets() {
  const logo = new Image();
  logo.src = "/li-fang-logo.png";
  await Promise.all([
    logo.decode(),
    document.fonts.load(`800 123px ${timer}`),
    document.fonts.load(`700 16px ${ui}`),
  ]);
  return logo;
}

function drawAverage(ctx: CanvasRenderingContext2D, average: string, colors: typeof classic) {
  ctx.save();
  ctx.font = `800 123px ${timer}`;
  const metrics = ctx.measureText(average);
  const width = metrics.width;
  ctx.font = `800 52px ${timer}`;
  const total = width + 8 + ctx.measureText("s").width;
  // Leave enough room for the slanted ascenders, even for three-digit times.
  const scale = Math.min(1.04, 312 / total);
  ctx.translate(173 + metrics.actualBoundingBoxLeft * scale / 2, 188);
  ctx.transform(scale, 0, -0.158, 1, 0, 0);
  ctx.fillStyle = colors.accent;
  ctx.fillText("s", width + 8 - total / 2, -2);
  ctx.fillStyle = colors.ink;
  ctx.font = `800 123px ${timer}`;
  ctx.fillText(average, -total / 2, 0);
  ctx.restore();
}

function drawFinishLine(ctx: CanvasRenderingContext2D, cube: HTMLCanvasElement, colors: typeof classic) {
  ctx.save();
  ctx.translate(180, 287);
  ctx.rotate(-Math.PI / 15);
  const field = ctx.createLinearGradient(-185, -52, 153, 203);
  field.addColorStop(0, colors.start);
  field.addColorStop(1, colors.end);
  ctx.fillStyle = field;
  ctx.fillRect(-240, 0, 480, 280);
  ctx.fillStyle = colors.stripe;
  ctx.fillRect(-210, -22, 420, 4);
  ctx.fillRect(-210, -15, 420, 4);
  ctx.fillStyle = "rgba(255,255,255,0.29)";
  for (let x = -216; x < 216; x += 24) {
    ctx.fillRect(x, 0, 12, 12);
    ctx.fillRect(x + 12, 12, 12, 12);
  }
  ctx.shadowColor = "rgba(0,18,64,0.2)";
  ctx.shadowOffsetY = 24;
  ctx.shadowBlur = 18;
  ctx.drawImage(cube, -91, -98, 186, 186);
  ctx.restore();
}

function drawSolves(ctx: CanvasRenderingContext2D, entry: DailyLevelEntry, colors: typeof classic) {
  const excluded = getDailyLevelExcludedSolveIndexes(entry.solves);
  const column = 328 / entry.solves.length;
  ctx.fillStyle = "rgba(255,255,255,0.27)";
  ctx.fillRect(16, 389, 328, 1);
  ctx.textAlign = "center";
  entry.solves.forEach(({ ms }, index) => {
    const x = 16 + column * (index + 0.5);
    ctx.fillStyle = "rgba(255,255,255,0.24)";
    if (index) ctx.fillRect(x - column / 2, 413, 1, 41);
    ctx.font = `600 12px ${ui}`;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.fillText(`#${index + 1}`, x, 422);
    const time = fmtSeconds(ms);
    ctx.font = `800 22px ${timer}`;
    ctx.fillStyle = excluded.has(index) ? colors.excluded : colors.result;
    ctx.fillText(time, x, 453, column - 9);
    if (excluded.has(index)) {
      const width = Math.min(column - 9, ctx.measureText(time).width);
      ctx.fillRect(x - width / 2, 445, width, 1.6);
    }
  });
}

export function drawDailyTestPoster(
  canvas: HTMLCanvasElement, entry: DailyLevelEntry, title: string, nightMode: boolean,
  logo: HTMLImageElement, cube: HTMLCanvasElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const colors = nightMode ? night : classic;
  // The entire 360 × 480 design is painted at 3×, independent of the display's pixel ratio.
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  const paper = ctx.createLinearGradient(0, 0, 144, 538);
  paper.addColorStop(0.28, colors.paper);
  paper.addColorStop(0.65, colors.tint);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 360, 480);
  ctx.drawImage(logo, 20, 20, 22, 22);
  ctx.textAlign = "left";
  ctx.fillStyle = colors.ink;
  ctx.font = `700 16px ${ui}`;
  ctx.fillText("LiFang.io", 47, 37, 67);
  ctx.font = `700 18px ${ui}`;
  ctx.fillText(title, 22, 80);
  const divider = 34 + ctx.measureText(title).width;
  ctx.fillStyle = colors.line;
  ctx.fillRect(divider, 65, 1, 19);
  ctx.fillStyle = colors.muted;
  ctx.font = `600 18px ${ui}`;
  ctx.fillText("Ao5", divider + 13, 80);
  ctx.textAlign = "right";
  ctx.font = `550 13px ${ui}`;
  ctx.fillText(entry.localDate.replaceAll("-", "."), 338, 36);
  ctx.textAlign = "left";
  drawAverage(ctx, fmtSeconds(entry.averageMs), colors);
  drawFinishLine(ctx, cube, colors);
  drawSolves(ctx, entry, colors);
}
