import { INGREDIENT_IMG, TREAT_IMG } from "./food-images";
import type { Ingredient, RecipeId } from "./hearth-store";

/** The Golden Hearth's food, as 3D-rendered pictures (food-images.ts). Decorative: the name always sits next to them. */
/**
 * A food picture that tries once more, a moment later, if it fails to load (a slow or dropped
 * connection), instead of staying a broken box until the page is reloaded.
 */
function FoodImg({ src, className }: { src: string; className?: string }) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className={`object-contain ${className ?? ""}`}
      decoding="async"
      draggable={false}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.dataset.retried) return;
        img.dataset.retried = "1";
        window.setTimeout(() => { img.src = `${src}?retry=1`; }, 1500);
      }}
    />
  );
}

export function IngredientIcon({ kind, className }: { kind: Ingredient; className?: string }) {
  return <FoodImg src={INGREDIENT_IMG[kind]} className={className} />;
}

export function TreatIcon({ id, className }: { id: RecipeId; className?: string }) {
  return <FoodImg src={TREAT_IMG[id]} className={className} />;
}

/** A small flame, for headings and the goal markers. */
export function FlameGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2 C13 6 18 8.5 18 14 C18 18 15.3 21.5 12 21.5 C8.7 21.5 6 18 6 14.5 C6 11.5 7.6 9.8 9 8.5 C9 11 10 12.5 11 13 C10.5 9 11 5 12 2 Z" fill="#E08A3A" />
      <path d="M12 10.5 C13 13 15 14.5 15 17 C15 19 13.6 20.5 12 20.5 C10.4 20.5 9 19 9 17.2 C9 15.6 10 14.6 10.8 14 C11 15.4 11.6 16 12.2 16.2 C11.8 14 11.6 12.4 12 10.5 Z" fill="#F4C860" />
    </svg>
  );
}
