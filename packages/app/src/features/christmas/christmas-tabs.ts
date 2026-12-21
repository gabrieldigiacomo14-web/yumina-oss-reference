/** The places on the Christmas page: the village itself, and what you walk into from it. The page address keeps the open one (?tab=wishes). */
export const CHRISTMAS_TABS = ["village", "wheel", "wishes", "hearth", "feast"] as const;
export type ChristmasTab = (typeof CHRISTMAS_TABS)[number];

/** The place a `?tab=` value names; anything else is the village. */
export function christmasTab(value: unknown): ChristmasTab {
  return (CHRISTMAS_TABS as readonly unknown[]).includes(value) ? (value as ChristmasTab) : "village";
}
