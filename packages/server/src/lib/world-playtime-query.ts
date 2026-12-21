import { sql } from "drizzle-orm";

/** Recorded time, across language versions. Never read message content.
 * This is foreground session time, not an estimate of a world's story length.
 * The creator's own sessions count like anyone else's (owner, 2026-10-11: an
 * alt account could inflate it anyway); Studio sessions (ephemeral) never do.
 * Play carried over from outside Yumina (worlds.carried_*) is added once per
 * language family; its interactions come back apart so the card can add them.
 */
export function worldPlaytimeQuery(ids: readonly string[]) {
  return sql`
    SELECT requested.id,
      (COALESCE(SUM(GREATEST(ps.playtime_seconds, 0)), 0) + COALESCE(MAX(carried.seconds), 0))::double precision AS seconds,
      COALESCE(MAX(carried.interactions), 0)::integer AS carried_interactions
    FROM worlds requested
    JOIN worlds member ON member.id = requested.id OR (
      requested.language_group_id IS NOT NULL AND member.language_group_id = requested.language_group_id
    )
    LEFT JOIN play_sessions ps ON ps.world_id = member.id
      AND ps.ephemeral = false
    LEFT JOIN LATERAL (
      SELECT SUM(family.carried_playtime_seconds) AS seconds, SUM(family.carried_interactions) AS interactions
      FROM worlds family WHERE family.id = requested.id OR (
        requested.language_group_id IS NOT NULL AND family.language_group_id = requested.language_group_id
      )
    ) carried ON true
    WHERE requested.id IN (${ids.length ? sql.join(ids.map(id => sql`${id}`), sql`, `) : sql`NULL`})
    GROUP BY requested.id
  `;
}
