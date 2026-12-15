"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_COLOR_PALETTE_ID,
  DEFAULT_ORIENTATION,
  getFaceHexColors,
  isValidOrientation,
  loadBackFaceProjectionDistance,
  loadBackFaceProjectionEnabled,
  loadCubeColorPaletteId,
  loadCubeRenderMaxFps,
  loadCubeOrientation,
  normalizeBackFaceProjectionDistance,
  saveBackFaceProjectionDistance,
  saveBackFaceProjectionEnabled,
  saveCubeColorPaletteId,
  saveCubeRenderMaxFps,
  saveCubeOrientation,
  type CubeColorPaletteId,
  type CubeRenderMaxFps,
  type CubeOrientation,
} from "@/lib/cube/cube-appearance";
import { loadCubeStyle, saveCubeStyle, type CubeStyle } from "@/lib/cube/cube-style";
import { subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { touchLocalUserDataPackageUpdatedAt } from "@/lib/account/user-data-package";

type CubeAppearanceContextValue = {
  orientation: CubeOrientation;
  cubeStyle: CubeStyle;
  colorPaletteId: CubeColorPaletteId;
  faceColors: Record<CubeFace, string>;
  renderMaxFps: CubeRenderMaxFps;
  backFaceProjectionEnabled: boolean;
  backFaceProjectionDistance: number;
  setOrientation(next: CubeOrientation): void;
  setCubeStyle(next: CubeStyle): void;
  setColorPaletteId(next: CubeColorPaletteId): void;
  setRenderMaxFps(next: CubeRenderMaxFps): void;
  setBackFaceProjectionEnabled(next: boolean): void;
  setBackFaceProjectionDistance(next: number): void;
  resetOrientation(): void;
  resetColorPalette(): void;
};

const CubeAppearanceContext = createContext<CubeAppearanceContextValue | null>(null);

export function CubeAppearanceProvider({ children }: { children: ReactNode }) {
  const [orientation, setOrientationState] = useState(loadCubeOrientation);
  const [cubeStyle, setCubeStyleState] = useState(loadCubeStyle);
  const [colorPaletteId, setColorPaletteIdState] = useState(loadCubeColorPaletteId);
  const [renderMaxFps, setRenderMaxFpsState] = useState(loadCubeRenderMaxFps);
  const [backFaceProjectionEnabled, setBackFaceProjectionEnabledState] = useState(loadBackFaceProjectionEnabled);
  const [backFaceProjectionDistance, setBackFaceProjectionDistanceState] = useState(loadBackFaceProjectionDistance);

  useEffect(() => subscribeStatisticsArchiveChange(() => {
    const nextOrientation = loadCubeOrientation();
    setOrientationState((current) => (
      current.top === nextOrientation.top && current.front === nextOrientation.front
        ? current
        : nextOrientation
    ));
    setCubeStyleState(loadCubeStyle());
    setColorPaletteIdState(loadCubeColorPaletteId());
    setRenderMaxFpsState(loadCubeRenderMaxFps());
    setBackFaceProjectionEnabledState(loadBackFaceProjectionEnabled());
    setBackFaceProjectionDistanceState(loadBackFaceProjectionDistance());
  }), []);

  const setOrientation = useCallback((next: CubeOrientation) => {
    if (!isValidOrientation(next.top, next.front)) return;
    setOrientationState(next);
    saveCubeOrientation(next);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const resetOrientation = useCallback(() => {
    setOrientationState(DEFAULT_ORIENTATION);
    saveCubeOrientation(DEFAULT_ORIENTATION);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const setCubeStyle = useCallback((next: CubeStyle) => {
    setCubeStyleState(next);
    saveCubeStyle(next);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const setColorPaletteId = useCallback((next: CubeColorPaletteId) => {
    setColorPaletteIdState(next);
    saveCubeColorPaletteId(next);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const resetColorPalette = useCallback(() => {
    setColorPaletteIdState(DEFAULT_COLOR_PALETTE_ID);
    saveCubeColorPaletteId(DEFAULT_COLOR_PALETTE_ID);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const setRenderMaxFps = useCallback((next: CubeRenderMaxFps) => {
    setRenderMaxFpsState(next);
    saveCubeRenderMaxFps(next);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const setBackFaceProjectionEnabled = useCallback((next: boolean) => {
    setBackFaceProjectionEnabledState(next);
    saveBackFaceProjectionEnabled(next);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const setBackFaceProjectionDistance = useCallback((next: number) => {
    const normalized = normalizeBackFaceProjectionDistance(next);
    setBackFaceProjectionDistanceState(normalized);
    saveBackFaceProjectionDistance(normalized);
    touchLocalUserDataPackageUpdatedAt();
  }, []);

  const faceColors = useMemo(() => getFaceHexColors(orientation, colorPaletteId), [orientation, colorPaletteId]);

  const value = useMemo<CubeAppearanceContextValue>(
    () => ({
      orientation,
      cubeStyle,
      colorPaletteId,
      faceColors,
      renderMaxFps,
      backFaceProjectionEnabled,
      backFaceProjectionDistance,
      setOrientation,
      setCubeStyle,
      setColorPaletteId,
      setRenderMaxFps,
      setBackFaceProjectionEnabled,
      setBackFaceProjectionDistance,
      resetOrientation,
      resetColorPalette,
    }),
    [
      orientation,
      cubeStyle,
      colorPaletteId,
      faceColors,
      renderMaxFps,
      backFaceProjectionEnabled,
      backFaceProjectionDistance,
      setOrientation,
      setCubeStyle,
      setColorPaletteId,
      setRenderMaxFps,
      setBackFaceProjectionEnabled,
      setBackFaceProjectionDistance,
      resetOrientation,
      resetColorPalette,
    ],
  );

  return <CubeAppearanceContext.Provider value={value}>{children}</CubeAppearanceContext.Provider>;
}

export function useCubeAppearance(): CubeAppearanceContextValue {
  const ctx = useContext(CubeAppearanceContext);
  if (!ctx) throw new Error("useCubeAppearance must be used within CubeAppearanceProvider");
  return ctx;
}
