import { DEFAULT_POOL } from "@yumina/shared";
import { isAccessibleOfficialModel } from "./provider-model-selection";

/**
 * What to send with when the server refuses the selected model for the player's plan.
 *
 * The usual case is a new player: the default model is Sonnet 4.6, the first three replies on it
 * are free, and the fourth send is refused with MODEL_NOT_ALLOWED. The player never chose that
 * model, so the message must go out on a free one instead of failing.
 *
 * Keeps the player's own mix when it holds a model their plan can run; otherwise the default mix.
 * `model` is null only when nothing free is left to try, and the caller then shows the error.
 */
export function planGateFallback(
  pool: ReadonlyArray<{ modelId: string }>,
  failedModel: string,
  plan: string,
): { useDefaultPool: boolean; model: string | null } {
  const usable = (id: string) => id !== failedModel && isAccessibleOfficialModel(id, plan);
  if (pool.length >= 2) {
    const own = pool.find((entry) => usable(entry.modelId));
    if (own) return { useDefaultPool: false, model: own.modelId };
  }
  const fallback = DEFAULT_POOL.find((entry) => usable(entry.modelId));
  return { useDefaultPool: true, model: fallback?.modelId ?? null };
}
