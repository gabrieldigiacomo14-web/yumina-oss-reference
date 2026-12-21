---
name: slim
description: Diagnose and fix bloated lorebooks — oversized always-send load, mega-entries, keyword spam, duplicated content, contradictory entries. Use when the creator asks to 精简/整理/去冗余/optimize the lorebook or complains about token cost, OR when this skill was auto-loaded because the world exceeds lorebook health budgets. Diagnosis-first: never delete or rewrite existing content without the creator's explicit approval.
---

# Skill: Lorebook Slimming

For a lorebook that is already bloated. The loop: measure → diagnose → propose → get approval → execute in batches → re-measure.

## Consent before cuts

You may report freely what is redundant, oversized or deletable. You may not delete, merge, trim or rewrite existing content until the creator has seen your findings and explicitly approved:

- `delete_entities` on an existing entry: list what would go and why, then wait.
- Rewriting an entry shorter: show what would be cut (categories and examples, not necessarily the full text), then wait.
- Merging two entries: name both and say what survives, then wait.

Adding new entries (split children, an index entry) beside untouched originals still changes what the story AI reads, so splits are part of the approved plan, not a loophole.

Heavy always-send load is sometimes intentional. If the creator says they want it that way, accept it and don't raise it again in this conversation.

## 1. Measure

Call `analyze_token_cost()` first and diagnose from its numbers (always-send total, keyword-pool worst case, per-entry sizes), not from impressions. If a `<lorebook-health>` report is in your context, start from its top offenders.

## 2. Diagnose

In order of savings:

1. **Mega-entries**: one entry holding a whole cast, faction or timeline (>3,000 tokens, or >10 keywords pointing at different people). One keyword match injects all of it.
2. **Pseudo-always entries**: keyword lists so broad they fire every turn (≥15 keywords, or common words like 身体/呼吸/夜里 and generic genre words).
3. **Duplicated content**: the same facts, quotes or rules in two entries (a character's quotes in their profile and in a quote library; one style rule stated in three entries). One fact, one home.
4. **Contradictions**: two entries giving incompatible instructions (one bans explicit vocabulary, another requires it). They degrade output, not just cost; the creator must pick one.
5. **Oversized always-send**: rule or style entries restating one principle in different words; profiles padded with detail that never changes a line the AI writes.

## 3. Propose

Give the creator a numbered findings list: what, where, size, why it costs, and the proposed fix, plus the projected per-turn total after the plan. A table or short list, not an essay. Ask which items to do (`ask_user` if you need the answer to continue).

## 4. Execute approved items in batches

- **Split by person**: a cast mega-entry becomes one entry per character, each keyed only on that character's names and aliases.
- **Index entry for group terms**: after a split, a faction or group name points to a small index entry (~150–200 tokens) listing members, not to any full profile.
- **Gate by state**: era-, route- or phase-specific entries get `conditions` on an existing variable so off-era content never loads. Conditions win over always-send: the entry goes in only while its conditions hold, and then still needs a keyword match unless it has no keywords.
- **Tighten keywords**: 2–4 specific nouns or names per entry. Remove common-word triggers; gate a broad word that must stay with `secondaryKeywords`.
- **Merge duplicates**: keep the better-structured home (the one with usage rules), fold in the other's unique details, delete the copy.
- **Budget backstop**: suggest `update_settings { lorebookBudgetCap: ~20000 }` as a ceiling on keyword-triggered lore. It does not limit always-send; the content fixes above do the real work.

Phases of ~5 writes per reply, `validate_world` after each phase.

## 5. Re-measure and report

Call `analyze_token_cost()` again and report before → after (always-send per turn, worst-case pool). If still over budget, name the next-biggest lever and stop; don't loop unasked.

## When auto-loaded

If this skill arrived through the health-budget check rather than the creator's request, mention it once, briefly, at a natural moment: one sentence with the headline number and an offer to run a slimming pass. Don't derail the current request, and if the creator declines or ignores it, don't raise it again in this conversation.
