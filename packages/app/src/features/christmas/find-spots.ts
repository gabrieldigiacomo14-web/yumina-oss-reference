import type { CSSProperties } from "react";
import type { FindSpot } from "./hearth-store";

/**
 * Christmas 2026, The Golden Hearth's hidden ingredients: which page an
 * address belongs to, and where on the screen each of the server's six
 * places (slots) is. The sack peeks in from the screen's right edge, a third
 * of it out of sight, at six heights below the page's title and tabs and
 * above whatever it keeps along the bottom. A place inside the page sat on
 * whatever that page had there (a button in the Community header, a thread's
 * title, a card's cover), and the left edge is the menu.
 */
export function findSpotFor(pathname: string): FindSpot | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/app" || p.startsWith("/app/hub")) return "discover";
  if (p.startsWith("/app/library")) return "library";
  if (p.startsWith("/app/community")) return "community";
  if (p.startsWith("/app/profile")) return "profile";
  return null;
}

export const FIND_PLACES: CSSProperties[] = [
  { right: "-20px", top: "40%" },
  { right: "-20px", top: "70%" },
  { right: "-20px", top: "60%" },
  { right: "-20px", top: "max(250px, 30%)" },
  { right: "-20px", top: "50%" },
  { right: "-20px", top: "78%" },
];

/**
 * On phones content fills the width, to 12-16px from each edge. The sack is
 * smaller there (hidden-ingredient.css) and shows about as much as that
 * margin, so it can be found without sitting on a word or a button.
 */
export const FIND_PLACES_PHONE: CSSProperties[] = [
  { right: "-26px", top: "34%" },
  { left: "-26px", top: "52%" },
  { right: "-26px", top: "68%" },
  { left: "-26px", top: "28%" },
  { right: "-26px", top: "50%" },
  { left: "-26px", top: "72%" },
];

/** Where each page is, for the "still hiding on" links on the Hearth tab. */
// Typed as plain addresses, like edition/routes HOSTED_ROUTES: the community
// page is not in the open-source edition's router, and naming it as a route
// type broke that build.
export const FIND_PAGE: Record<FindSpot, string> = {
  discover: "/",
  library: "/app/library",
  community: "/app/community",
  profile: "/app/profile",
};
