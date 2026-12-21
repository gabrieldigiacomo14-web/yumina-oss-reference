import { findTagEntry, tagSpellings } from "@yumina/shared";

const multiplayer = findTagEntry("Multiplayer")!;
const spellings = tagSpellings(multiplayer).map(s => `'${s.replaceAll("'", "''")}'`).join(", ");

// Match worldPlayerCapacity with no tag fallback. Using existing tags as evidence
// of multiplayer here would keep the tag forever after the creator switches it off.
export const WORLD_MULTIPLAYER_TAG_DDL = `
SELECT pg_advisory_xact_lock(hashtext('yumina-world-multiplayer-tag'));

CREATE OR REPLACE FUNCTION worlds_multiplayer_tags(input_tags jsonb, mp jsonb, game_path text, audience text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  other_tags jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(elem ORDER BY ord), '[]'::jsonb) INTO other_tags
    FROM jsonb_array_elements(input_tags) WITH ORDINALITY AS t(elem, ord)
    WHERE lower(btrim(elem #>> '{}')) NOT IN (${spellings});

  IF mp->'enabled' = 'true'::jsonb
    OR (mp->'enabled' IS NULL AND mp->>'mode' = 'rules')
    OR mp->>'moduleId' IN ('krew', 'avalon')
    OR rtrim(game_path, '/') IN ('/pvz', '/krew') THEN
    -- Reserve a slot before applying the tag cap, keeping both audience tags.
    RETURN worlds_tags_with_audience('["联机"]'::jsonb || other_tags, audience);
  END IF;
  RETURN other_tags;
END;
$fn$;

CREATE OR REPLACE FUNCTION worlds_sync_multiplayer_tag()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  NEW.tags := worlds_multiplayer_tags(NEW.tags, NEW.schema #> '{settings,multiplayer}', NEW.game_path, NEW.target_audience);
  RETURN NEW;
END;
$fn$;

DO $install$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid = 'worlds'::regclass AND tgname = 'worlds_sync_multiplayer_tag_trg') THEN
    -- PostgreSQL runs this after worlds_audience_sync_trg and worlds_schema_derived_trg.
    -- RETURNING and live version snapshots therefore see the corrected tags.
    CREATE TRIGGER worlds_sync_multiplayer_tag_trg
      BEFORE INSERT OR UPDATE OF schema, game_path, tags, target_audience, status, is_published ON worlds
      FOR EACH ROW WHEN (NEW.is_published AND NEW.status = 'published')
      EXECUTE FUNCTION worlds_sync_multiplayer_tag();
  END IF;
END;
$install$;
`;

// Run separately, after releasing the CREATE TRIGGER table lock. Mark completion
// in the same transaction as the repair so a failed attempt can safely retry.
export const RECONCILE_MULTIPLAYER_TAGS = `
DO $repair$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('yumina-world-multiplayer-tag'));
  IF EXISTS (SELECT FROM pg_trigger WHERE tgrelid = 'worlds'::regclass
    AND tgname = 'worlds_sync_multiplayer_tag_trg' AND obj_description(oid, 'pg_trigger') IS NULL) THEN
    UPDATE worlds SET tags = tags
      WHERE is_published AND status = 'published'
        AND tags IS DISTINCT FROM worlds_multiplayer_tags(tags, schema #> '{settings,multiplayer}', game_path, target_audience);
    COMMENT ON TRIGGER worlds_sync_multiplayer_tag_trg ON worlds IS 'Reconciled published multiplayer tags';
  END IF;
END;
$repair$;
`;
