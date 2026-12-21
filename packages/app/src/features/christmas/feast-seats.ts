import type { RecipeId } from "./hearth-store";

/**
 * Christmas 2026, The Feast Table (server: lib/feast-table.ts), laid out like
 * the Thanksgiving canteen's long table: everyone who baked has a seat with
 * their own mushie, every treat they baked on the table in front of them, and
 * their name under it. Seats go in the order people first baked; the table
 * runs right forever.
 */
const API = import.meta.env?.VITE_API_URL || "";

export interface FeastSummary {
  /** Dishes on the table. */
  total: number;
  /** The recipes, in the order `counts` uses. */
  recipes: RecipeId[];
  /** Seats: everyone with a dish on the table. */
  seats: number;
  /** The viewer's seat (signed in and on the table), null if none yet; absent for guests. */
  mySeat?: number | null;
  /** Where the viewer's own dishes are on the table (signed in only): its length is how many have reached it. */
  mine?: number[];
}

export interface Seat { name: string | null; counts: number[] }
export interface SeatPage { from: number; seats: Seat[] }

export async function fetchFeastSummary(): Promise<FeastSummary> {
  const res = await fetch(`${API}/api/christmas/feast`, { credentials: "include" });
  if (!res.ok) throw new Error(`feast ${res.status}`);
  return ((await res.json()) as { data: FeastSummary }).data;
}

export async function fetchSeats(from: number, limit: number): Promise<SeatPage> {
  const res = await fetch(`${API}/api/christmas/feast/seats?from=${from}&limit=${limit}`);
  if (!res.ok) throw new Error(`feast seats ${res.status}`);
  return ((await res.json()) as { data: SeatPage }).data;
}

/** Seats per request. */
export const SEAT_PAGE = 100;

// ── Layout ──────────────────────────────────────────────────────────────────
// Every seat is drawn at a base size of 300 × 470 and scaled by `k`: big on a
// wide screen ("zoomed in"), smaller on tablets and phones.

export const BASE_W = 300;
export const BASE_H = 470;

export function seatScale(viewportWidth: number): number {
  return viewportWidth >= 1100 ? 1 : viewportWidth >= 640 ? 0.8 : 0.66;
}

/** Where each dish sits in a seat (base units): one row for up to three, a back row and a front row for more. */
export interface Slot { x: number; y: number; size: number }
export function dishSlots(n: number): Slot[] {
  if (n <= 0) return [];
  if (n === 1) return [{ x: 150, y: 340, size: 130 }];
  if (n === 2) return [{ x: 92, y: 340, size: 112 }, { x: 208, y: 340, size: 112 }];
  if (n === 3) return [{ x: 58, y: 342, size: 96 }, { x: 150, y: 342, size: 96 }, { x: 242, y: 342, size: 96 }];
  const back = [{ x: 62, y: 312, size: 84 }, { x: 150, y: 312, size: 84 }, { x: 238, y: 312, size: 84 }];
  const front = n === 4 ? [{ x: 150, y: 360, size: 98 }]
    : n === 5 ? [{ x: 100, y: 360, size: 98 }, { x: 200, y: 360, size: 98 }]
      : [{ x: 56, y: 362, size: 92 }, { x: 150, y: 362, size: 92 }, { x: 244, y: 362, size: 92 }];
  return [...back, ...front];
}

/** The treats a seat has, most-baked first (ties in recipe order). */
export function seatDishes(seat: Seat, recipes: readonly RecipeId[]): { id: RecipeId; n: number }[] {
  return recipes
    .map((id, k) => ({ id, n: seat.counts[k] ?? 0, k }))
    .filter((d) => d.n > 0)
    .sort((a, b) => b.n - a.n || a.k - b.k)
    .map(({ id, n }) => ({ id, n }));
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * The seat mushies: the official mascot in twelve happy poses (six new Christmas
 * ones eating each treat, Jason's six from the Thanksgiving canteen), each
 * standing on the bottom edge of its picture so it meets the table at its waist.
 */
export const POSES = [
  "/christmas/mushies/cocoa.webp",
  "/christmas/mushies/gingerbread.webp",
  "/christmas/mushies/cookie.webp",
  "/christmas/mushies/eggnog.webp",
  "/christmas/mushies/yule.webp",
  "/christmas/mushies/tart.webp",
  "/christmas/mushies/candycane.webp",
  "/christmas/mushies/laugh.webp",
  "/christmas/mushies/wave.webp",
  "/christmas/mushies/toast.webp",
  "/christmas/mushies/fork.webp",
  "/christmas/mushies/full.webp",
];
/**
 * Which pose sits at each seat (Jack, Dec 1): one character per seat, a digit
 * 0-9 or a/b indexing POSES, repeating every POSE_CODE.length seats. Mixed up,
 * and the same pose is never within 5 seats of itself, even across the wrap
 * (checked in feast-seats.test.ts).
 */
export const POSE_CODE = "61235b0a134957b31694280b69518b647a8b35279105a861034b8a7013b4905a326b897a";

/** A seat's mushie: from the pose code, facing either way (fixed per seat). */
export function seatPose(index: number): { src: string; flip: boolean } {
  const i = ((index % POSE_CODE.length) + POSE_CODE.length) % POSE_CODE.length;
  const src = POSES[parseInt(POSE_CODE[i]!, 36)]!;
  return { src, flip: ((hash(String(index)) >>> 7) & 1) === 1 };
}
