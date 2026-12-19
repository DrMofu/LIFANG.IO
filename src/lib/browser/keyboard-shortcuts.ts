"use client";

import { useSyncExternalStore } from "react";

export function isTextEntryTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "image"].includes(target.type);
  }
  return target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

export function isFormulaTextEntryTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
}

type DeviceNavigator = Pick<Navigator, "userAgent" | "maxTouchPoints"> & {
  platform?: string;
  userAgentData?: { mobile?: boolean };
};

function shouldShowKeyboardHints(device: DeviceNavigator) {
  const handheld = device.userAgentData?.mobile
    || /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|PlayBook/i.test(device.userAgent);
  const desktopModeIPad = (/Macintosh/i.test(device.userAgent) || device.platform === "MacIntel")
    && device.maxTouchPoints > 1;
  return !handheld && !desktopModeIPad;
}

const subscribe = () => () => undefined;
const getClientSnapshot = () => shouldShowKeyboardHints(navigator);
const getServerSnapshot = () => false;

export function useKeyboardHints() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
