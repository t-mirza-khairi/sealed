"use client";

import { createContext, useContext } from "react";
import { HERO_THEME, type HeroTheme } from "./theme";

export const HeroThemeContext = createContext<HeroTheme>(HERO_THEME.light);

export function useHeroTheme(): HeroTheme {
  return useContext(HeroThemeContext);
}
