/**
 * Music generation — Google Lyria 3 and Lyria 4 through OpenRouter.
 *
 * OpenRouter lists exactly two music models (2026-09-21), and both bill per
 * piece rather than per token: `pricing.prompt` / `completion` read 0 and the
 * price is in the description. `usage.cost` on the response carries the real
 * charge, so the route bills from that and only falls back to these numbers
 * when the field is missing. Audio comes back only with `stream: true`, as
 * base64 slices on `choices[0].delta.audio.data`.
 */
/** A music model by its length: Lyria 3's 30 s clip and 150 s piece, and Lyria 4, which makes the length its
 *  words ask for (about three minutes when they name none; up to five). */
export type MusicLength = "clip" | "full" | "lyria4";

export interface MusicModel {
  id: string;
  /** How the model is named on the card, so the two lengths read as two models. */
  label: string;
  /** Listed price per generated piece, USD. */
  priceUsd: number;
  /** Rough duration of one piece, for the author's expectations. */
  seconds: number;
}

export const MUSIC_MODELS: Record<MusicLength, MusicModel> = {
  clip: { id: "google/lyria-3-clip-preview", label: "Lyria 3 Clip", priceUsd: 0.04, seconds: 30 },
  full: { id: "google/lyria-3-pro-preview", label: "Lyria 3 Pro", priceUsd: 0.08, seconds: 150 },
  // 2026-12-18 on OpenRouter: $0.10 a request, whatever the length. Tried: no length named came back 195 s, "a
  // 90-second" piece 86 s, each in about 15 s. Google's own API can redo one section of a track; through
  // OpenRouter an audio input with such a request came back as a new whole piece, so only plain generation is used.
  lyria4: { id: "google/lyria-4", label: "Lyria 4", priceUsd: 0.10, seconds: 180 },
};

export const MUSIC_MAX_PROMPT_CHARS = 600;

/** The platform markup on the provider's charge — the same 1.2 every chat
 *  model carries in model_prices. Music has no row there (it is billed per
 *  piece, not per token), so the multiplier lives here. */
export const MUSIC_MARKUP = 1.2;

export function isMusicLength(value: unknown): value is MusicLength {
  return value === "clip" || value === "full" || value === "lyria4";
}
