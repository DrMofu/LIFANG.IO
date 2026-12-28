"use client";

import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from "react";

export type ReadingPosition = { hash: string; top?: number };
type Origin = ReadingPosition & { searchOrigin?: ReadingPosition };
export type Display = "plain" | "colors" | "code";

type Navigation = {
  display: Display;
  setDisplay: (value: Display) => void;
  origin: Origin | null;
  setOrigin: (value: Origin) => void;
  pendingRef: RefObject<Origin | null>;
};

const NavigationContext = createContext<Navigation | null>(null);

// The article layout stays mounted while the reader compares different PLLs.
export function PllNavigationProvider({ children }: { children: ReactNode }) {
  const [display, setDisplay] = useState<Display>("plain");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const pendingRef = useRef<Origin | null>(null);
  return (
    <NavigationContext.Provider value={{ display, setDisplay, origin, setOrigin, pendingRef }}>
      {children}
    </NavigationContext.Provider>
  );
}

export function usePllNavigation() {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error("Missing PLL article layout");
  return navigation;
}
