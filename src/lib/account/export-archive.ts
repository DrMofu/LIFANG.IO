import { buildUserDataExportPayload } from "@/lib/account/user-data-package";
import { ArchiveChangedError } from "@/lib/records/archive-write";
import { readArchiveForBackup, readArchiveHistory } from "@/lib/records/indexed-archives";
import { archiveView, type ArchiveView } from "@/lib/records/solve-history";
import { loadAverageTimeSettings } from "@/lib/records/average-time";
import { loadConsoleLoggingSettings } from "@/lib/settings/console-logging";
import { loadPracticeInspectionSettings } from "@/lib/training/practice-inspection";

type Appearance = Pick<Parameters<typeof buildUserDataExportPayload>[0],
  "orientation" | "cubeStyle" | "colorPaletteId" | "renderMaxFps" | "backFaceProjectionEnabled" | "backFaceProjectionDistance">;

export async function exportArchive(view: ArchiveView, name: string, appearance: Appearance) {
  return buildPayload(view, name, appearance, await readArchiveHistory(view));
}

export async function exportCloudArchive(view: ArchiveView, appearance: Appearance) {
  const { history, blockSizes } = await readArchiveForBackup(view);
  // Keep the stored name stable across language changes.
  return { payload: buildPayload(view, view.archive.name, appearance, history), blockSizes };
}

function buildPayload(view: ArchiveView, name: string, appearance: Appearance, history: ArchiveView["history"]) {
  if (history.length !== view.count || archiveView() !== view) throw new ArchiveChangedError();
  return buildUserDataExportPayload({
    ...appearance,
    activeArchiveId: view.archive.id,
    activeArchiveName: name,
    history,
    dailyLevels: view.levels,
    dailyPractice: view.practice,
    averageSettings: loadAverageTimeSettings(),
    inspectionSettings: loadPracticeInspectionSettings(),
    consoleLoggingSettings: loadConsoleLoggingSettings(),
  });
}
