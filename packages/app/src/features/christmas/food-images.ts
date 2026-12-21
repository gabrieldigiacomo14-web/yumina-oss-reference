import type { Ingredient, RecipeId } from "./hearth-store";

/**
 * The Golden Hearth's food: 2D anime-style pictures of each treat (on its plate) and ingredient,
 * in the look of the Thanksgiving canteen's dishes (made in Yumina's Atelier, cut out, trimmed, WebP in
 * public/christmas/food/). Decorative: the name always sits next to them.
 */
export const TREAT_IMG: Record<RecipeId, string> = {
  cocoa: "/christmas/food/cocoa.webp",
  gingerbread: "/christmas/food/gingerbread.webp",
  cookies: "/christmas/food/cookies.webp",
  eggnog: "/christmas/food/eggnog.webp",
  yule: "/christmas/food/yule.webp",
  tart: "/christmas/food/tart.webp",
};
export const INGREDIENT_IMG: Record<Ingredient, string> = {
  flour: "/christmas/food/ing-flour.webp",
  sugar: "/christmas/food/ing-sugar.webp",
  butter: "/christmas/food/ing-butter.webp",
  egg: "/christmas/food/ing-egg.webp",
  milk: "/christmas/food/ing-milk.webp",
  cocoa: "/christmas/food/ing-cocoa.webp",
  ginger: "/christmas/food/ing-ginger.webp",
  cranberry: "/christmas/food/ing-cranberry.webp",
};

/** Each treat served on a white and gold plate, seen from a seat at the table (The Feast Table). */
export const TREAT_PLATE_IMG: Record<RecipeId, string> = {
  cocoa: "/christmas/food/plate-cocoa.webp",
  gingerbread: "/christmas/food/plate-gingerbread.webp",
  cookies: "/christmas/food/plate-cookies.webp",
  eggnog: "/christmas/food/plate-eggnog.webp",
  yule: "/christmas/food/plate-yule.webp",
  tart: "/christmas/food/plate-tart.webp",
};
/** The place setting's silver fork and knife, and a glass. */
export const CUTLERY_IMG = "/christmas/food/cutlery.webp";
export const GLASS_IMG = "/christmas/food/glass.webp";
