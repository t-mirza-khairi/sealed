"use client";

import { createContext, useContext, type RefObject } from "react";
import { ZERO_IDLE_OFFSET, type ActiveCard, type IdleOffset } from "../pose";

export type HeroMotionState = {
  offset: IdleOffset;
  activeCard: ActiveCard;
};

export const INITIAL_HERO_MOTION: HeroMotionState = {
  offset: ZERO_IDLE_OFFSET,
  activeCard: "brief",
};

export const HeroMotionContext = createContext<RefObject<HeroMotionState> | null>(null);

export function useHeroMotion(): RefObject<HeroMotionState> | null {
  return useContext(HeroMotionContext);
}
