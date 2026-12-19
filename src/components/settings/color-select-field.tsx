"use client";

import { AppearanceSelect } from "@/components/settings/appearance-select";
import { useLanguage } from "@/components/i18n/language-provider";
import { COLOR_LABEL, COLOR_LIST, type CubeColor } from "@/lib/cube/cube-appearance";

export function ColorSelectField({
  id,
  selected,
  paletteColors,
  disabledColors,
  onSelect,
}: {
  id: string;
  selected: CubeColor;
  paletteColors: Record<CubeColor, string>;
  disabledColors?: CubeColor[];
  onSelect(color: CubeColor): void;
}) {
  const { t } = useLanguage();
  return (
    <AppearanceSelect id={id} selected={selected} onSelect={onSelect} columns={2}
      options={COLOR_LIST.map((value) => ({
        value,
        label: t(COLOR_LABEL[value]),
        colors: [paletteColors[value]],
        disabled: disabledColors?.includes(value),
      }))} />
  );
}
