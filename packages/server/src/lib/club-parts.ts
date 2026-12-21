/**
 * Open-source edition stub. Clubs are part of yumina.io; on your own install
 * nothing on a card is kept for a club's members, so everyone gets every part.
 */
import type { ClubLockChange, ClubLockedParts, ClubPartsSummary } from "@yumina/shared";
import { OPEN_TO_ALL, type ClubStanding } from "./member-parts.js";

export function clubPartsActive(_now: Date = new Date()): boolean {
  return false;
}

/** A club read ahead of a standing check. There are none here. */
export interface OpenClub { id: string; creator_id: string }

export async function openClubOfWorld(_worldId: string, _options: Record<string, unknown> = {}): Promise<OpenClub | null> {
  return null;
}

export async function clubStandingFor(_viewerId: string | null | undefined, _world: { id: string; creatorId: string | null }, _options: Record<string, unknown> = {}): Promise<ClubStanding> {
  return OPEN_TO_ALL;
}

export async function testStandingFor(_world: { creatorId: string | null }, _playAs: string, _options: Record<string, unknown> = {}): Promise<ClubStanding> {
  return OPEN_TO_ALL;
}

export async function validPlayAs(_creatorId: string | null, _playAs: unknown, _options: Record<string, unknown> = {}): Promise<string | null> {
  return null;
}

export class ClubPartsError extends Error {
  constructor(readonly code: "club_required" | "unknown_rank" | "too_many") {
    super("Clubs are not part of this install");
  }
}

/** Nothing can be kept for a club here: a change to the marks leaves the card with none. */
export async function changeClubLocked(_worldId: string, _creatorId: string, _changes: readonly ClubLockChange[], _options: Record<string, unknown> = {}): Promise<ClubLockedParts | null | undefined> {
  return null;
}

export async function clubPartsSummary(_worldId: string, _viewerId: string | null, _options: Record<string, unknown> = {}): Promise<ClubPartsSummary | null> {
  return null;
}
