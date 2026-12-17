"use client";

import { useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { SettingsFormDialog } from "@/components/settings/settings-dialog";
import { SettingNumber } from "@/components/ui/setting-controls";
import { AVERAGE_TIME_METHOD_LABELS, type AverageTimeMethod, type AverageTimeSettings } from "@/lib/records/average-time";

const fields = [
  { name: "sampleSize", label: "settings.recentCount", min: 1, max: 100 },
  { name: "trimBest", label: "settings.trimBest", min: 0, max: 20 },
  { name: "trimWorst", label: "settings.trimWorst", min: 0, max: 20 },
] as const;

export function StableScoreSetting({ settings, onSave }: {
  settings: AverageTimeSettings;
  onSave(settings: AverageTimeSettings): void;
}) {
  const { t } = useLanguage();
  const [method, setMethod] = useState<AverageTimeMethod | null>(null);
  const [emptySample, setEmptySample] = useState(false);

  function save(form: HTMLFormElement) {
    if (!method) return;
    const values = new FormData(form);
    const next = { ...settings, method, sampleSize: Number(values.get("sampleSize")) };
    if (method === "trimmed") {
      next.trimBest = Number(values.get("trimBest"));
      next.trimWorst = Number(values.get("trimWorst"));
      if (next.trimBest + next.trimWorst >= next.sampleSize) {
        setEmptySample(true);
        return;
      }
    }
    onSave(next);
    setMethod(null);
  }

  return (
    <div className="settings-inline-select-row">
      <div className="settings-setting-title">{t("settings.stableDefinition")}</div>
      <div role="group" className="ui-setting-segments" aria-label={t("settings.stableDefinition")}>
        {(Object.keys(AVERAGE_TIME_METHOD_LABELS) as AverageTimeMethod[]).map((choice) => (
          <button key={choice} type="button" aria-haspopup="dialog" aria-pressed={settings.method === choice}
            className={`ui-setting-segment${settings.method === choice ? " active" : ""}`}
            onClick={() => { setEmptySample(false); setMethod(choice); }}>
            {t(AVERAGE_TIME_METHOD_LABELS[choice])}
          </button>
        ))}
      </div>
      {method && (
        <SettingsFormDialog title={t(AVERAGE_TIME_METHOD_LABELS[method])} confirmLabel={t("保存")}
          onCancel={() => setMethod(null)} onSubmit={save}>
          {fields.map(({ name, label, min, max }) => (method === "trimmed" || name === "sampleSize") && (
            <label className="ui-setting-row settings-average-field" key={name}>
              <span>{t(label)}</span>
              <SettingNumber name={name} required min={min} max={max} value={settings[name]}
                aria-label={t(label)} onInput={() => setEmptySample(false)} />
            </label>
          ))}
          {emptySample && <p role="alert" className="settings-average-error">{t("settings.trimEmpty")}</p>}
        </SettingsFormDialog>
      )}
    </div>
  );
}
