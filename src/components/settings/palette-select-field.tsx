"use client";

import { AppearanceSelect } from "@/components/settings/appearance-select";
import { useLanguage } from "@/components/i18n/language-provider";
import { COLOR_LIST, COLOR_PALETTES, type CubeColorPaletteId } from "@/lib/cube/cube-appearance";

const COLOR_PALETTE_OPTIONS = Object.entries(COLOR_PALETTES) as Array<
  [CubeColorPaletteId, (typeof COLOR_PALETTES)[CubeColorPaletteId]]
>;

export function PaletteSelectField({
  id,
  selected,
  onSelect,
}: {
  id: string;
  selected: CubeColorPaletteId;
  onSelect(paletteId: CubeColorPaletteId): void;
}) {
  const { t } = useLanguage();
  return (
    <AppearanceSelect id={id} selected={selected} onSelect={onSelect} columns={1}
      options={COLOR_PALETTE_OPTIONS.map(([value, palette]) => ({
        value,
        label: t(palette.label),
        colors: COLOR_LIST.map((color) => palette.colors[color]),
      }))} />
  );
}
